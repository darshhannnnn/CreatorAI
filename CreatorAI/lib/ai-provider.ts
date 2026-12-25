/**
 * AI Provider Configuration
 * 
 * Centralized AI SDK configuration with:
 * - Google Gemini provider setup
 * - Model configurations
 * - Error handling & retry logic
 * - Timeout management
 * - Type-safe structured outputs
 * - Production-grade logging
 */

import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createVertex } from '@ai-sdk/google-vertex';
import { VERTEX, isVertexEnabled, prepareVertexCredentials } from '@/lib/genai-client';
import { generateText, generateObject, streamText, stepCountIs, LanguageModel, type ToolSet } from 'ai';
import { z } from 'zod';
import { createLogger } from '@/lib/logger';
import { assertAISDKResultAllowed, toSafetyError } from '@/lib/safety';
import { getModelChain, getProviderOptions, isModelUnavailableError, type ModelTier } from '@/lib/model-config';

// Create dedicated logger for AI provider
const log = createLogger('ai-provider');

// Environment validation
const ENV_API_KEY = process.env.GOOGLE_GEMINI_API_KEY || process.env.GEMINI_API_KEY || '';

type GoogleProvider = ReturnType<typeof createGoogleGenerativeAI>;

// Singleton providers – used as default fallback
let _defaultProvider: GoogleProvider | null = null;
let _vertexProvider: GoogleProvider | null = null;

/**
 * Get or create the Gemini provider.
 * - Vertex AI mode (GOOGLE_GENAI_USE_VERTEXAI=true): one provider using Application Default
 *   Credentials, billed to GOOGLE_CLOUD_PROJECT. Per-user API keys are ignored.
 * - Otherwise: a per-user provider when apiKey is supplied, else the env-var singleton.
 */
export function getGoogleProvider(apiKey?: string): GoogleProvider {
  if (isVertexEnabled()) {
    if (!_vertexProvider) {
      prepareVertexCredentials();
      // Both providers expose the same (modelId) => LanguageModel call signature
      _vertexProvider = createVertex({ project: VERTEX.project, location: VERTEX.location }) as unknown as GoogleProvider;
    }
    return _vertexProvider;
  }
  if (apiKey) {
    return createGoogleGenerativeAI({ apiKey });
  }
  if (!ENV_API_KEY) {
    // Return a provider with a placeholder key.
    // It won't crash at import time — the error surfaces at actual API call time,
    // which is correct since per-user keys are injected at request time.
    console.warn('[ai-provider] No GOOGLE_GEMINI_API_KEY env var set. Per-user keys required.');
    return createGoogleGenerativeAI({ apiKey: 'MISSING_KEY' });
  }
  if (!_defaultProvider) {
    _defaultProvider = createGoogleGenerativeAI({ apiKey: ENV_API_KEY });
  }
  return _defaultProvider;
}

// Initialize Google Generative AI provider (backward-compatible alias)
const google = new Proxy(function(){} as unknown as ReturnType<typeof createGoogleGenerativeAI>, {
  apply(_target: any, _thisArg: any, args: any[]) {
    return (getGoogleProvider() as any)(...args);
  },
  get(_target, prop, receiver) {
    if (prop === 'prototype' || prop === 'constructor') return undefined;
    return Reflect.get(getGoogleProvider(), prop, receiver);
  },
}) as ReturnType<typeof createGoogleGenerativeAI>;

// ============================================================================
// MODEL CONFIGURATIONS
// ============================================================================

/**
 * Model types used by callers. Each maps to a tier in lib/model-config.ts:
 * planning work uses 'reasoning', everything else uses 'flash'.
 */
const MODEL_TIERS = {
  flash: 'flash',
  pro: 'flash',
  knowledgeGraph: 'flash',
  reasoning: 'reasoning',
} as const satisfies Record<string, ModelTier>;

export type ModelType = keyof typeof MODEL_TIERS;

/** Resolve the ordered model chain (primary, then fallback) for a model type. */
function resolveModelChain(modelType: ModelType, apiKey?: string) {
  const tier = MODEL_TIERS[modelType];
  const provider = getGoogleProvider(apiKey);
  return {
    tier,
    providerOptions: getProviderOptions(tier),
    chain: getModelChain(tier).map((id) => ({ id, model: provider(id) as LanguageModel })),
  };
}

// ============================================================================
// GENERATION OPTIONS
// ============================================================================

export interface GenerationOptions {
  /** Maximum retries on failure (default: 3) */
  maxRetries?: number;
  /** Timeout in milliseconds (default: 120000 = 2 minutes) */
  timeout?: number;
  /** Temperature for generation (default: varies by use case) */
  temperature?: number;
  /** Max output tokens (default: varies by model) */
  maxTokens?: number;
  /** Abort signal for cancellation */
  abortSignal?: AbortSignal;
}

const DEFAULT_OPTIONS: Required<GenerationOptions> = {
  maxRetries: 3,
  timeout: 120000, // 2 minutes
  temperature: 0.8,
  maxTokens: 8192,
  abortSignal: undefined as any, // Will be created per-request
};

// ============================================================================
// SAFE GENERATION FUNCTIONS
// ============================================================================

/**
 * Run a generation call against the tier's model chain.
 * Retries with exponential backoff, and moves to the fallback model when the
 * current model is overloaded, out of quota or unavailable.
 */
async function runWithModelChain<R>(
  label: string,
  modelType: ModelType,
  apiKey: string | undefined,
  maxRetries: number,
  timeout: number,
  call: (model: LanguageModel, providerOptions: ReturnType<typeof getProviderOptions>) => Promise<R>
): Promise<{ result: R | null; error?: string; blocked?: boolean }> {
  const { chain, providerOptions } = resolveModelChain(modelType, apiKey);
  const startTime = Date.now();
  let lastError: Error | null = null;
  let modelIndex = 0;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const { id, model } = chain[modelIndex];
    try {
      log.debug(`${label} attempt ${attempt}/${maxRetries}`, { model: id, timeout });
      const result = await call(model, providerOptions);
      assertAISDKResultAllowed(result as { finishReason?: string });
      log.info(`${label} success`, { model: id, attempt, duration: Date.now() - startTime });
      return { result };
    } catch (error) {
      lastError = error as Error;
      log.warn(`${label} attempt ${attempt} failed`, { model: id, error: lastError.message });

      // Safety blocks are final: another attempt or model must not be used to get around them
      const safetyError = toSafetyError(error);
      if (safetyError) {
        log.warn(`${label} blocked by safety filters`, { model: id, reason: safetyError.reason });
        return { result: null, error: safetyError.message, blocked: true };
      }

      if (lastError.message.includes('401') || lastError.message.includes('API key')) {
        log.error('Invalid API key, not retrying', lastError);
        break;
      }
      if (lastError.name === 'TimeoutError' && attempt >= 2) break;

      if (isModelUnavailableError(error) && modelIndex < chain.length - 1) {
        modelIndex += 1;
        log.warn(`${label} switching to fallback model`, { from: id, to: chain[modelIndex].id });
        continue;
      }

      if (attempt < maxRetries) {
        await delay(Math.min(1000 * Math.pow(2, attempt - 1), 10000));
      }
    }
  }

  return { result: null, error: lastError?.message || `Unknown error in ${label}` };
}

/**
 * Generate text with automatic retry, timeout, model fallback and error handling
 */
export async function safeGenerateText(
  prompt: string,
  options: GenerationOptions & { model?: ModelType; apiKey?: string } = {}
): Promise<{ text: string; success: boolean; error?: string }> {
  const {
    model: modelType = 'flash',
    apiKey,
    maxRetries = DEFAULT_OPTIONS.maxRetries,
    timeout = DEFAULT_OPTIONS.timeout,
    temperature = DEFAULT_OPTIONS.temperature,
  } = options;

  const { result, error } = await runWithModelChain('generateText', modelType, apiKey, maxRetries, timeout,
    (model, providerOptions) => generateText({
      model,
      prompt,
      temperature,
      providerOptions,
      abortSignal: AbortSignal.timeout(timeout),
    })
  );

  return result ? { text: result.text, success: true } : { text: '', success: false, error };
}

/**
 * Generate structured JSON output with Zod schema validation
 * This GUARANTEES the output matches your schema - no parsing errors!
 */
export async function safeGenerateObject<T>(
  prompt: string,
  schema: z.ZodType<T>,
  options: GenerationOptions & { model?: ModelType; apiKey?: string } = {}
): Promise<{ object: T | null; success: boolean; error?: string }> {
  const {
    model: modelType = 'flash',
    apiKey,
    maxRetries = DEFAULT_OPTIONS.maxRetries,
    timeout = DEFAULT_OPTIONS.timeout,
    temperature = 0.7, // Lower for structured output
  } = options;

  const { result, error } = await runWithModelChain('generateObject', modelType, apiKey, maxRetries, timeout,
    (model, providerOptions) => generateObject({
      model,
      prompt,
      schema,
      temperature,
      providerOptions,
      abortSignal: AbortSignal.timeout(timeout),
    })
  );

  return result
    ? { object: result.object as T, success: true }
    : { object: null, success: false, error: error || 'Failed to generate structured output' };
}

/**
 * Run a tool-calling loop: the model calls tools until it answers or hits maxSteps.
 * Tools must be idempotent (upserts, merges), because a failed attempt is retried
 * after some tool calls may already have run.
 */
export async function safeGenerateWithTools(
  input: { system: string; prompt: string; tools: ToolSet; maxSteps?: number },
  options: GenerationOptions & { model?: ModelType; apiKey?: string } = {}
): Promise<{ text: string; steps: number; success: boolean; error?: string }> {
  const {
    model: modelType = 'flash',
    apiKey,
    maxRetries = 2,
    timeout = DEFAULT_OPTIONS.timeout,
    temperature = 0.2, // Low: graph edits should be precise
  } = options;

  const { result, error } = await runWithModelChain('generateWithTools', modelType, apiKey, maxRetries, timeout,
    (model, providerOptions) => generateText({
      model,
      system: input.system,
      prompt: input.prompt,
      tools: input.tools,
      stopWhen: stepCountIs(input.maxSteps ?? 12),
      temperature,
      providerOptions,
      abortSignal: AbortSignal.timeout(timeout),
    })
  );

  return result
    ? { text: result.text, steps: result.steps.length, success: true }
    : { text: '', steps: 0, success: false, error };
}

/**
 * Stream text generation with real-time output
 */
export async function safeStreamText(
  prompt: string,
  options: GenerationOptions & { model?: ModelType; apiKey?: string; onChunk?: (chunk: string) => void } = {}
) {
  const {
    model: modelType = 'flash',
    apiKey,
    timeout = DEFAULT_OPTIONS.timeout,
    temperature = DEFAULT_OPTIONS.temperature,
    onChunk,
  } = options;

  const { chain, providerOptions } = resolveModelChain(modelType, apiKey);

  try {
    const result = streamText({
      model: chain[0].model,
      prompt,
      temperature,
      providerOptions,
      abortSignal: AbortSignal.timeout(timeout),
    });

    let fullText = '';

    for await (const chunk of result.textStream) {
      fullText += chunk;
      onChunk?.(chunk);
    }

    return {
      text: fullText,
      success: true,
    };
  } catch (error) {
    console.error('[AI SDK] streamText failed:', error);
    return {
      text: '',
      success: false,
      error: (error as Error).message,
    };
  }
}

// ============================================================================
// SCHEMA DEFINITIONS FOR AGENTS
// ============================================================================

/**
 * Content Context schema (Content Intelligence Core output)
 * Field names are kept from the original story schema; descriptions give the creator meaning.
 */
export const StoryContextSchema = z.object({
  genre: z.string().describe('Content niche and format (e.g., tech review - long-form YouTube)'),
  themes: z.array(z.string()).describe('3-5 core topics or messages'),
  tone: z.object({
    formality: z.enum(['formal', 'informal', 'mixed']),
    sentiment: z.enum(['dark', 'light', 'neutral', 'complex']),
    pacing: z.enum(['slow', 'steady', 'fast', 'variable']),
  }),
  narrativeStructure: z.object({
    type: z.enum([
      'hook-value-cta', 'listicle', 'tutorial', 'story-arc', 'interview', 'review',
      'three-act', 'hero-journey', 'nonlinear', 'episodic', 'frame-narrative',
    ]).describe('Closest content structure'),
    currentAct: z.number().describe('Current section number in the script'),
    totalActs: z.number().describe('Total number of sections in the script'),
  }),
  writingStyle: z.object({
    perspective: z.enum(['first-person', 'third-person-limited', 'third-person-omniscient', 'second-person']),
    tense: z.enum(['past', 'present', 'mixed']),
    voice: z.string().describe("The creator's voice and on-camera personality"),
  }),
  mainConflict: z.string().describe('Core viewer problem or tension the content resolves'),
  setting: z.string().describe('Primary shoot setup or location'),
  timePeriod: z.string().describe('Target platforms and intended runtime'),
});

export type StoryContextOutput = z.infer<typeof StoryContextSchema>;

/**
 * Character schema for Knowledge Graph
 */
export const CharacterSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  description: z.string(),
  traits: z.array(z.string()),
  motivations: z.array(z.string()),
  relationships: z.array(z.string()),
  firstAppearance: z.string(),
  status: z.string(),
});

/**
 * Full Knowledge Graph schema
 */
export const KnowledgeGraphSchema = z.object({
  characters: z.array(CharacterSchema),
  locations: z.array(z.object({
    id: z.string(),
    name: z.string(),
    type: z.string(),
    description: z.string(),
    significance: z.string(),
    connectedLocations: z.array(z.string()),
  })),
  objects: z.array(z.object({
    id: z.string(),
    name: z.string(),
    type: z.string(),
    description: z.string(),
    significance: z.string(),
    currentLocation: z.string(),
    owner: z.string(),
  })),
  events: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    chapter: z.number(),
    timestamp: z.string(),
    participants: z.array(z.string()),
    location: z.string(),
    causedBy: z.array(z.string()),
    effects: z.array(z.string()),
    type: z.enum(['action', 'dialogue', 'revelation', 'conflict', 'resolution']),
  })),
  relationships: z.array(z.object({
    id: z.string(),
    from: z.string(),
    to: z.string(),
    type: z.string(),
    description: z.string(),
    strength: z.number(),
    evolution: z.array(z.string()),
  })),
  plotThreads: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    status: z.enum(['active', 'resolved', 'dormant', 'foreshadowed']),
    startChapter: z.number(),
    endChapter: z.number().optional(),
    relatedCharacters: z.array(z.string()),
    relatedEvents: z.array(z.string()),
  })),
});

export type KnowledgeGraphOutput = z.infer<typeof KnowledgeGraphSchema>;

/**
 * Timeline/Temporal data schema
 */
export const TimelineSchema = z.object({
  chronologicalEvents: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    chapter: z.number(),
    timestamp: z.string(),
    participants: z.array(z.string()),
    location: z.string(),
  })),
  flashbacks: z.array(z.object({
    eventId: z.string(),
    narrativePosition: z.number(),
    description: z.string(),
  })),
  flashForwards: z.array(z.object({
    eventId: z.string(),
    narrativePosition: z.number(),
    description: z.string(),
  })),
  causalChains: z.array(z.object({
    cause: z.string(),
    effects: z.array(z.string()),
    validated: z.boolean(),
  })),
  temporalIssues: z.array(z.object({
    id: z.string(),
    type: z.enum(['paradox', 'inconsistency', 'gap', 'overlap']),
    description: z.string(),
    severity: z.enum(['low', 'medium', 'high', 'critical']),
    affectedEvents: z.array(z.string()),
    suggestion: z.string(),
  })),
  storyDuration: z.string(),
  narrativePace: z.string(),
});

export type TimelineOutput = z.infer<typeof TimelineSchema>;

/**
 * Continuity Report schema
 */
export const ContinuityReportSchema = z.object({
  contradictions: z.array(z.object({
    id: z.string(),
    type: z.string(),
    description: z.string(),
    locations: z.array(z.string()),
    isIntentional: z.boolean(),
  })),
  intentionalChoices: z.array(z.string()),
  errors: z.array(z.object({
    id: z.string(),
    type: z.string(),
    description: z.string(),
    severity: z.enum(['low', 'medium', 'high', 'critical']),
    suggestion: z.string(),
  })),
  warnings: z.array(z.string()),
  continuityScore: z.number().min(0).max(100),
  recommendations: z.array(z.string()),
});

export type ContinuityReportOutput = z.infer<typeof ContinuityReportSchema>;

/**
 * Creative Suggestions schema
 */
export const CreativeSuggestionsSchema = z.object({
  sceneSuggestions: z.array(z.object({
    title: z.string(),
    description: z.string(),
    placement: z.string(),
    characters: z.array(z.string()),
    purpose: z.string(),
    emotionalBeat: z.string(),
  })),
  plotDevelopments: z.array(z.object({
    idea: z.string(),
    rationale: z.string(),
    impact: z.string(),
    relatedThreads: z.array(z.string()),
  })),
  dialogueImprovements: z.array(z.object({
    original: z.string().optional(),
    improved: z.string(),
    character: z.string(),
    context: z.string(),
    reason: z.string(),
  })),
  characterArcGuidance: z.array(z.object({
    character: z.string(),
    currentStage: z.string(),
    nextSteps: z.array(z.string()),
    emotionalJourney: z.string(),
    potentialConflicts: z.array(z.string()),
  })),
  themeReinforcements: z.array(z.string()),
  alternativeScenarios: z.array(z.string()),
});

export type CreativeSuggestionsOutput = z.infer<typeof CreativeSuggestionsSchema>;

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Create fallback response when generation completely fails
 */
export function createFallbackResponse(agentType: string): any {
  console.warn(`[AI SDK] Creating fallback response for ${agentType}`);
  
  switch (agentType) {
    case 'story-intelligence':
      return {
        genre: 'unknown',
        themes: ['analysis pending'],
        tone: { formality: 'mixed', sentiment: 'neutral', pacing: 'steady' },
        narrativeStructure: { type: 'three-act', currentAct: 1, totalActs: 3 },
        writingStyle: { perspective: 'third-person-limited', tense: 'past', voice: 'neutral' },
        mainConflict: 'Unable to analyze - please retry',
        setting: 'unknown',
        timePeriod: 'unknown',
      };
    case 'knowledge-graph':
      return {
        characters: [],
        locations: [],
        objects: [],
        events: [],
        relationships: [],
        plotThreads: [],
      };
    case 'temporal-reasoning':
      return {
        chronologicalEvents: [],
        flashbacks: [],
        flashForwards: [],
        causalChains: [],
        temporalIssues: [],
        storyDuration: 'unknown',
        narrativePace: 'unknown',
      };
    case 'continuity-validator':
      return {
        contradictions: [],
        intentionalChoices: [],
        errors: [],
        warnings: ['Analysis incomplete - please retry'],
        continuityScore: 0,
        recommendations: ['Retry analysis for accurate results'],
      };
    case 'creative-coauthor':
      return {
        sceneSuggestions: [],
        plotDevelopments: [],
        dialogueImprovements: [],
        characterArcGuidance: [],
        themeReinforcements: [],
        alternativeScenarios: [],
      };
    case 'thumbnail-designer':
      return {
        titleOptions: [],
        thumbnails: [],
        colorPalette: [],
        notes: 'Thumbnail design failed. Please run the agent again.',
      };
    default:
      return { error: 'Analysis failed', message: 'Please retry' };
  }
}

// ============================================================================
// EXPORTS
// ============================================================================

export { google, generateText, generateObject, streamText, z };
