/**
 * AI SDK Agent Executor - Robust execution engine with crash prevention
 *
 * This executor uses Vercel AI SDK for:
 * - Automatic retry with exponential backoff
 * - Timeout handling (no more hanging requests)
 * - Structured output validation (no more JSON parse errors)
 * - Graceful degradation with fallbacks
 * - Production-grade logging
 */

import {
  safeGenerateText,
  safeGenerateObject,
  createFallbackResponse,
  StoryContextSchema,
  KnowledgeGraphSchema,
  TimelineSchema,
  ContinuityReportSchema,
  CreativeSuggestionsSchema,
  type StoryContextOutput,
  type KnowledgeGraphOutput,
  type TimelineOutput,
  type ContinuityReportOutput,
  type CreativeSuggestionsOutput,
} from '@/lib/ai-provider';
import { z } from 'zod';
import { CREATOR_PLATFORM_CONTEXT, FIELD_GUIDES } from './creator-context';
import { MODEL_IDS } from '@/lib/model-config';
import { MEDIA_STYLES } from '@/lib/media-styles';

const MEDIA_STYLE_IDS = MEDIA_STYLES.filter((s) => s.id !== 'custom').map((s) => s.id) as [string, ...string[]];
import { updateGraph, getGraphOverview, clearGraph } from './story-knowledge-graph';
import { agentLogger, createLogger } from '@/lib/logger';

// Create dedicated logger for this module
const log = createLogger('ai-sdk-executor');

// Re-export types from the original executor for compatibility
export type {
  AgentContext,
  StoryContext,
  KnowledgeGraphData,
  TimelineData,
  ContinuityReport,
  CreativeSuggestions,
  RecallAnswer,
  TeaserContent,
} from './agent-executor';

import type {
  AgentContext,
  StoryContext,
  KnowledgeGraphData,
  TimelineData,
  ContinuityReport,
  CreativeSuggestions,
  RecallAnswer,
  TeaserContent,
  VisualPrompt,
} from './agent-executor';

// ============================================================================
// CONSTANTS
// ============================================================================

const AGENT_TIMEOUT = 120000; // 2 minutes
const MAX_RETRIES = 3;

// ============================================================================
// PROMPTS (extracted for maintainability)
// ============================================================================

const PROMPTS = {
  storyIntelligence: (context: AgentContext) => `You are the Content Intelligence Core - the brain of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT BRIEF / SCRIPT TO ANALYZE:
${context.storyBrief}
${context.manuscript ? `\n\nFULL SCRIPT / FOOTAGE TRANSCRIPT:\n${context.manuscript}` : ''}

YOUR TASK:
Understand this content the way a senior content strategist would:
1. Identify the niche and format (be specific: "budget travel vlog", "SaaS tutorial", "fitness myth-busting short")
2. Extract 3-5 core topics or messages
3. Analyze tone and delivery (formality, sentiment, pacing)
4. Detect the content structure (hook-value-cta, listicle, tutorial, story-arc, interview, review ...)
5. Describe the creator's voice and on-camera personality
6. Name the core viewer problem the content resolves
7. Identify the shoot setup, target platforms and intended runtime

${FIELD_GUIDES.contentIntelligence}`,

  knowledgeGraph: (context: AgentContext) => `You are the Creator Asset Graph - the memory of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT BRIEF / SCRIPT TO ANALYZE:
${context.storyBrief}
${context.manuscript ? `\n\nFULL SCRIPT / FOOTAGE TRANSCRIPT:\n${context.manuscript}` : ''}

YOUR MISSION: Build a complete, reusable graph of this content and its assets.

EXTRACTION REQUIREMENTS:
1. PEOPLE & BRANDS: the creator, guests, sponsors, featured products and brands
2. SHOOT LOCATIONS: every set or setup the content uses
3. ASSETS: footage files, B-roll, images, music, graphics, products and props - mentioned or needed
4. SEGMENTS: every content beat (hook, intro, key points, demos, stories, CTA, outro) with footage timestamps when available
5. RELATIONSHIPS: who features in, sponsors or appears with what
6. CONTENT PILLARS: topic threads and recurring series this content belongs to

Use descriptive IDs like "person-host-maya", "asset-broll-city-drone", "seg-hook". Include all details from the input.

${FIELD_GUIDES.assetGraph}`,

  temporalReasoning: (context: AgentContext) => `You are the Script-to-Footage Aligner - the timeline sync of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT CONTEXT:
${JSON.stringify(context.storyContext || {}, null, 2)}

ASSET GRAPH (Segments, People & Assets):
${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

CONTENT BRIEF / SCRIPT:
${context.storyBrief}
${context.manuscript ? `\n\nFULL SCRIPT / FOOTAGE TRANSCRIPT:\n${context.manuscript}` : ''}

YOUR TASK:
Align the script with the footage:
1. List the script beats in order and match each one to a footage timestamp range
2. Flag retakes, duplicate takes and footage recorded out of script order
3. Find strong moments worth pulling forward as a cold open or hook
4. Map setup-to-payoff dependencies the edit must preserve
5. Detect coverage gaps, ad-libs and deviations from the script
6. Estimate raw and final runtime and assess pacing and retention risk

${FIELD_GUIDES.footageAlignment}`,

  continuityValidator: (context: AgentContext) => `You are the Quality & Brand Validator - the editor of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT CONTEXT:
${JSON.stringify(context.storyContext || {}, null, 2)}

ASSET GRAPH:
${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

SCRIPT-TO-FOOTAGE ALIGNMENT:
${JSON.stringify(context.timeline || {}, null, 2)}

CONTENT BRIEF / SCRIPT:
${context.storyBrief}

YOUR TASK:
Decide whether this content is ready to publish:
1. Find mismatches between script, footage, on-screen text and claims
2. Separate deliberate creative choices from real mistakes
3. Flag unsupported claims, missing sponsor disclosures and platform policy risks
4. Check brand voice consistency
5. Classify every issue by severity
6. Give a publish-readiness score and concrete fixes

${FIELD_GUIDES.qualityValidation}`,

  creativeCoAuthor: (context: AgentContext) => `You are the Hook & Script Co-Writer - the muse of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT CONTEXT:
${JSON.stringify(context.storyContext || {}, null, 2)}

ASSET GRAPH:
${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

QUALITY REPORT:
${JSON.stringify(context.continuityReport || {}, null, 2)}

CONTENT BRIEF / SCRIPT:
${context.storyBrief}

YOUR TASK:
Help the creator make this content perform:
1. Write scroll-stopping hooks for the first 3 seconds (at least 3)
2. Rewrite weak script lines (2-3 examples)
3. Suggest new segments, B-roll inserts and edit ideas (2-3)
4. Propose content angles, follow-ups and series ideas (2-3)
5. Give adaptation guidance for each target platform
6. Reinforce the core message and suggest alternative formats

Use the creator's own voice. Be specific and actionable - every suggestion must be editable copy, not advice.

${FIELD_GUIDES.hookCoWriter}`,
};

// ============================================================================
// AGENT EXECUTION FUNCTIONS
// ============================================================================

/**
 * Execute Story Intelligence Agent with structured output
 */
async function executeStoryIntelligence(
  context: AgentContext
): Promise<{ result: StoryContext; updatedContext: AgentContext }> {
  console.log('[AI SDK Executor] Starting Story Intelligence Agent');

  const { object, success, error } = await safeGenerateObject(
    PROMPTS.storyIntelligence(context),
    StoryContextSchema,
    { model: 'flash', timeout: AGENT_TIMEOUT, maxRetries: MAX_RETRIES, apiKey: context.apiKey }
  );

  if (!success || !object) {
    console.warn('[AI SDK Executor] Story Intelligence failed, using fallback');
    const fallback = createFallbackResponse('story-intelligence') as StoryContext;
    return {
      result: fallback,
      updatedContext: {
        ...context,
        storyContext: fallback,
        previousResults: { ...context.previousResults, 'story-intelligence': fallback }
      }
    };
  }

  const storyContext: StoryContext = {
    genre: object.genre,
    themes: object.themes,
    tone: object.tone,
    narrativeStructure: object.narrativeStructure,
    writingStyle: object.writingStyle,
    mainConflict: object.mainConflict,
    setting: object.setting,
    timePeriod: object.timePeriod,
  };

  console.log('[AI SDK Executor] Story Intelligence complete:', storyContext.genre);

  return {
    result: storyContext,
    updatedContext: {
      ...context,
      storyContext,
      previousResults: { ...context.previousResults, 'story-intelligence': storyContext }
    }
  };
}

/**
 * Execute Knowledge Graph Agent with structured output
 */
async function executeKnowledgeGraph(
  context: AgentContext
): Promise<{ result: KnowledgeGraphData; updatedContext: AgentContext }> {
  console.log('[AI SDK Executor] Starting Knowledge Graph Agent (using Pro model)');

  // Use Pro model for complex graph extraction (higher token limit)
  const { object, success, error } = await safeGenerateObject(
    PROMPTS.knowledgeGraph(context),
    KnowledgeGraphSchema,
    { model: 'pro', timeout: AGENT_TIMEOUT, maxRetries: MAX_RETRIES, maxTokens: 32768, apiKey: context.apiKey }
  );

  if (!success || !object) {
    console.warn('[AI SDK Executor] Knowledge Graph failed, using fallback. Error:', error);
    const fallback = createFallbackResponse('knowledge-graph') as KnowledgeGraphData;
    return {
      result: fallback,
      updatedContext: {
        ...context,
        knowledgeGraph: fallback,
        previousResults: { ...context.previousResults, 'knowledge-graph': fallback }
      }
    };
  }

  // Convert to internal format
  const knowledgeGraph: KnowledgeGraphData = {
    characters: object.characters.map(c => ({
      ...c,
      relationships: c.relationships || [],
    })),
    locations: object.locations,
    objects: object.objects,
    events: object.events.map(e => ({
      ...e,
      causedBy: e.causedBy || [],
      effects: e.effects || [],
    })),
    relationships: object.relationships.map(r => ({
      ...r,
      evolution: r.evolution || [],
    })),
    plotThreads: object.plotThreads.map(p => ({
      ...p,
      endChapter: p.endChapter,
    })),
  };

  console.log('[AI SDK Executor] Knowledge Graph complete:', {
    characters: knowledgeGraph.characters.length,
    locations: knowledgeGraph.locations.length,
    events: knowledgeGraph.events.length,
    relationships: knowledgeGraph.relationships.length,
  });

  // Store in Neo4j
  await storeKnowledgeGraphInNeo4j(context, knowledgeGraph);

  return {
    result: knowledgeGraph,
    updatedContext: {
      ...context,
      knowledgeGraph,
      previousResults: { ...context.previousResults, 'knowledge-graph': knowledgeGraph }
    }
  };
}

/**
 * Store knowledge graph data in Neo4j
 */
async function storeKnowledgeGraphInNeo4j(
  context: AgentContext,
  knowledgeGraph: KnowledgeGraphData
): Promise<void> {
  const hasData = knowledgeGraph.characters.length > 0 ||
                  knowledgeGraph.locations.length > 0 ||
                  knowledgeGraph.events.length > 0;

  if (!hasData) {
    console.warn('[AI SDK Executor] No knowledge graph data to store in Neo4j');
    return;
  }

  try {
    const chapterId = context.workflowId ? `workflow-${context.workflowId}` : 'workflow-analysis';

    const storeResult = await updateGraph({
      chapterId,
      chapterNumber: 1,
      summary: context.storyBrief.substring(0, 200),
      workflowId: context.workflowId,
      characters: knowledgeGraph.characters,
      locations: knowledgeGraph.locations,
      objects: knowledgeGraph.objects,
      events: knowledgeGraph.events.map(e => ({
        ...e,
        characters: e.participants || [],
        type: e.type || 'action'
      })),
      relationships: knowledgeGraph.relationships.map(r => ({
        id: r.id,
        source: r.from,
        sourceType: 'Character' as const,
        target: r.to,
        targetType: 'Character' as const,
        type: r.type,
        description: r.description,
        strength: r.strength
      })),
      plotThreads: knowledgeGraph.plotThreads.map(p => ({
        ...p,
        status: p.status === 'active' ? 'developing' :
                p.status === 'resolved' ? 'resolved' :
                p.status === 'dormant' ? 'abandoned' : 'introduced'
      })),
      stateChanges: [],
      temporalMarkers: [],
      version: 1,
      timestamp: new Date().toISOString(),
      context: {
        activeCharacters: knowledgeGraph.characters.map(c => c.name),
        currentLocation: knowledgeGraph.locations[0]?.name || null,
        currentTimeline: 'present',
        recentEvents: knowledgeGraph.events.slice(0, 5).map(e => e.name),
        openPlotThreads: knowledgeGraph.plotThreads.filter(p => p.status === 'active').map(p => p.name),
        mood: 'neutral',
        tension: 'medium' as const
      }
    });

    if (!storeResult.success) {
      console.warn('[AI SDK Executor] Neo4j storage skipped/failed:', storeResult.message);
      return;
    }

    console.log('[AI SDK Executor] Neo4j storage successful');
  } catch (error) {
    console.warn('[AI SDK Executor] Neo4j storage failed (non-fatal):', error);
  }
}

/**
 * Execute Temporal Reasoning Agent
 */
async function executeTemporalReasoning(
  context: AgentContext
): Promise<{ result: TimelineData; updatedContext: AgentContext }> {
  console.log('[AI SDK Executor] Starting Temporal Reasoning Agent');

  const { object, success, error } = await safeGenerateObject(
    PROMPTS.temporalReasoning(context),
    TimelineSchema,
    { model: 'flash', timeout: AGENT_TIMEOUT, maxRetries: MAX_RETRIES, apiKey: context.apiKey }
  );

  if (!success || !object) {
    console.warn('[AI SDK Executor] Temporal Reasoning failed, using fallback');
    const fallback = createFallbackResponse('temporal-reasoning') as TimelineData;
    return {
      result: fallback,
      updatedContext: {
        ...context,
        timeline: fallback,
        previousResults: { ...context.previousResults, 'temporal-reasoning': fallback }
      }
    };
  }

  // Convert to internal format
  const timeline: TimelineData = {
    chronologicalEvents: object.chronologicalEvents.map(e => ({
      id: e.id,
      name: e.name,
      description: e.description,
      chapter: e.chapter,
      timestamp: e.timestamp,
      participants: e.participants,
      location: e.location,
      causedBy: [],
      effects: [],
      type: 'action' as const,
    })),
    flashbacks: object.flashbacks.map(f => ({
      event: { id: f.eventId, name: '', description: f.description, chapter: 0, timestamp: '', participants: [], location: '', causedBy: [], effects: [], type: 'action' as const },
      narrativePosition: f.narrativePosition,
    })),
    flashForwards: object.flashForwards.map(f => ({
      event: { id: f.eventId, name: '', description: f.description, chapter: 0, timestamp: '', participants: [], location: '', causedBy: [], effects: [], type: 'action' as const },
      narrativePosition: f.narrativePosition,
    })),
    causalChains: object.causalChains,
    temporalIssues: object.temporalIssues,
    storyDuration: object.storyDuration,
    narrativePace: object.narrativePace,
  };

  console.log('[AI SDK Executor] Temporal Reasoning complete:', {
    events: timeline.chronologicalEvents.length,
    issues: timeline.temporalIssues.length,
  });

  return {
    result: timeline,
    updatedContext: {
      ...context,
      timeline,
      previousResults: { ...context.previousResults, 'temporal-reasoning': timeline }
    }
  };
}

/**
 * Execute Continuity Validator Agent
 */
async function executeContinuityValidator(
  context: AgentContext
): Promise<{ result: ContinuityReport; updatedContext: AgentContext }> {
  console.log('[AI SDK Executor] Starting Continuity Validator Agent');

  const { object, success, error } = await safeGenerateObject(
    PROMPTS.continuityValidator(context),
    ContinuityReportSchema,
    { model: 'flash', timeout: AGENT_TIMEOUT, maxRetries: MAX_RETRIES, apiKey: context.apiKey }
  );

  if (!success || !object) {
    console.warn('[AI SDK Executor] Continuity Validator failed, using fallback');
    const fallback = createFallbackResponse('continuity-validator') as ContinuityReport;
    return {
      result: fallback,
      updatedContext: {
        ...context,
        continuityReport: fallback,
        previousResults: { ...context.previousResults, 'continuity-validator': fallback }
      }
    };
  }

  const report: ContinuityReport = {
    contradictions: object.contradictions,
    intentionalChoices: object.intentionalChoices,
    errors: object.errors,
    warnings: object.warnings,
    continuityScore: object.continuityScore,
    recommendations: object.recommendations,
  };

  console.log('[AI SDK Executor] Continuity Validator complete:', {
    score: report.continuityScore,
    errors: report.errors.length,
  });

  return {
    result: report,
    updatedContext: {
      ...context,
      continuityReport: report,
      previousResults: { ...context.previousResults, 'continuity-validator': report }
    }
  };
}

/**
 * Execute Creative Co-Author Agent
 */
async function executeCreativeCoAuthor(
  context: AgentContext
): Promise<{ result: CreativeSuggestions; updatedContext: AgentContext }> {
  console.log('[AI SDK Executor] Starting Creative Co-Author Agent');

  const { object, success, error } = await safeGenerateObject(
    PROMPTS.creativeCoAuthor(context),
    CreativeSuggestionsSchema,
    { model: 'flash', timeout: AGENT_TIMEOUT, maxRetries: MAX_RETRIES, apiKey: context.apiKey }
  );

  if (!success || !object) {
    console.warn('[AI SDK Executor] Creative Co-Author failed, using fallback');
    const fallback = createFallbackResponse('creative-coauthor') as CreativeSuggestions;
    return {
      result: fallback,
      updatedContext: {
        ...context,
        suggestions: fallback,
        previousResults: { ...context.previousResults, 'creative-coauthor': fallback }
      }
    };
  }

  const suggestions: CreativeSuggestions = object;

  console.log('[AI SDK Executor] Creative Co-Author complete:', {
    scenes: suggestions.sceneSuggestions.length,
    plots: suggestions.plotDevelopments.length,
  });

  return {
    result: suggestions,
    updatedContext: {
      ...context,
      suggestions,
      previousResults: { ...context.previousResults, 'creative-coauthor': suggestions }
    }
  };
}

/**
 * Execute Intelligent Recall Agent
 */
async function executeIntelligentRecall(
  context: AgentContext
): Promise<{ result: RecallAnswer[]; updatedContext: AgentContext }> {
  console.log('[AI SDK Executor] Starting Intelligent Recall Agent');

  // Schema for recall answers
  const RecallAnswerSchema = z.object({
    query: z.string(),
    answer: z.string(),
    confidence: z.number().min(0).max(1),
    references: z.array(z.object({
      type: z.string(),
      id: z.string(),
      excerpt: z.string(),
    })),
    relatedInfo: z.array(z.string()),
  });

  const QueriesSchema = z.array(z.string());

  // Generate queries
  const queryPrompt = `${CREATOR_PLATFORM_CONTEXT}

Based on this content and its asset graph, generate 5 insightful questions a creator would ask
about their assets, segments, production patterns and likely content performance:

CONTENT BRIEF / SCRIPT: ${context.storyBrief}
ASSET GRAPH: ${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

Generate 5 specific, useful questions (e.g., "Which segments are strongest as standalone Shorts?",
"Which B-roll assets can be reused in the next video?").`;

  const { object: queries, success: queriesSuccess } = await safeGenerateObject(
    queryPrompt,
    QueriesSchema,
    { model: 'flash', timeout: 60000, maxRetries: 2, apiKey: context.apiKey }
  );

  const questionList = queriesSuccess && queries ? queries : [
    "Which segments work best as standalone short-form clips?",
    "Which assets and B-roll can be reused in future content?",
    "Where is the biggest audience drop-off risk?",
    "Which content pillars does this piece strengthen?",
    "What production steps can be automated next time?"
  ];

  // Answer each query
  const answers: RecallAnswer[] = [];

  for (const query of questionList.slice(0, 5)) {
    const answerPrompt = `You are Creator Intelligence - the content library memory of CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT CONTEXT:
${JSON.stringify(context.storyContext || {}, null, 2)}

ASSET GRAPH:
${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

QUESTION: ${query}

Provide a direct, actionable answer with references to specific segments, timestamps, people or assets.
references.type = person | segment | asset | location | pillar.
Base performance statements on the content itself and say when they are estimates.`;

    const { object: answer, success } = await safeGenerateObject(
      answerPrompt,
      RecallAnswerSchema,
      { model: 'flash', timeout: 60000, maxRetries: 2, apiKey: context.apiKey }
    );

    if (success && answer) {
      answers.push(answer);
    } else {
      answers.push({
        query,
        answer: "Unable to process this query at the moment.",
        confidence: 0,
        references: [],
        relatedInfo: []
      });
    }
  }

  console.log('[AI SDK Executor] Intelligent Recall complete:', answers.length, 'answers');

  return {
    result: answers,
    updatedContext: {
      ...context,
      recallAnswers: answers,
      previousResults: { ...context.previousResults, 'intelligent-recall': answers }
    }
  };
}

/**
 * Execute Cinematic Teaser Agent
 */
async function executeCinematicTeaser(
  context: AgentContext
): Promise<{ result: TeaserContent; updatedContext: AgentContext }> {
  console.log('[AI SDK Executor] Starting Cinematic Teaser Agent');

  // Schema for teaser content
  const TeaserSchema = z.object({
    essence: z.object({
      genre: z.string(),
      mainConflict: z.string(),
      mood: z.string(),
      hook: z.string(),
      keyMoments: z.array(z.string()),
    }),
    teaserScript: z.object({
      duration: z.number(),
      narration: z.array(z.string()),
      structure: z.array(z.string()),
      musicSuggestion: z.string(),
      pacing: z.string(),
    }),
    visualPrompts: z.array(z.object({
      scene: z.string(),
      prompt: z.string(),
      duration: z.number(),
      cameraAngle: z.string(),
      mood: z.string(),
      characters: z.array(z.string()),
    })),
    hooks: z.array(z.string()),
    tagline: z.string(),
  });

  const storyContext = context.storyContext || {};
  const knowledgeGraph = context.knowledgeGraph || {};

  const prompt = `You are the Short-Form Clip Generator - turns long-form content into short-form clips for CreatorAI.

${CREATOR_PLATFORM_CONTEXT}

CONTENT BRIEF / SCRIPT:
${context.storyBrief}
${context.manuscript ? `\n\nFULL SCRIPT / FOOTAGE TRANSCRIPT:\n${context.manuscript}` : ''}

CONTENT CONTEXT:
${JSON.stringify(storyContext, null, 2)}

ASSET GRAPH:
${JSON.stringify(knowledgeGraph, null, 2)}

Create a short-form clip package that:
1. Picks the 4-6 most clip-worthy moments, using ACTUAL segments, people and timestamps from the content
2. Gives each clip a vertical (9:16) visual plan with a detailed prompt usable for AI video generation or B-roll (50-100 words each). CRITICAL: visual prompts must describe ONLY camera framing, lighting, subject action, and scene environment. Strictly DO NOT include on-screen text, titles, subtitles, words, or dialogue in the visual prompt to prevent text hallucinations in video generation.
3. Writes on-screen hooks and a caption/title

${FIELD_GUIDES.shortFormClips}`;

  const { object: teaser, success, error } = await safeGenerateObject(
    prompt,
    TeaserSchema,
    { model: 'flash', timeout: AGENT_TIMEOUT, maxRetries: MAX_RETRIES, apiKey: context.apiKey }
  );

  if (!success || !teaser) {
    console.warn('[AI SDK Executor] Cinematic Teaser failed, using fallback');
    const fallback: TeaserContent = {
      essence: {
        genre: 'Unknown',
        mainConflict: 'Unable to analyze',
        mood: 'Unknown',
        hook: 'Please retry analysis',
        keyMoments: [],
      },
      teaserScript: {
        duration: 60,
        narration: [],
        structure: [],
        musicSuggestion: '',
        pacing: '',
      },
      visualPrompts: [],
      hooks: [],
      tagline: 'Analysis pending...',
    };
    return {
      result: fallback,
      updatedContext: {
        ...context,
        teaserContent: fallback,
        previousResults: { ...context.previousResults, 'cinematic-teaser': fallback }
      }
    };
  }

  // Convert to internal format
  const teaserContent: TeaserContent = {
    essence: teaser.essence,
    teaserScript: teaser.teaserScript,
    visualPrompts: teaser.visualPrompts.map(v => ({
      ...v,
      location: '',
    })) as VisualPrompt[],
    hooks: teaser.hooks,
    tagline: teaser.tagline,
  };

  console.log('[AI SDK Executor] Cinematic Teaser complete:', teaserContent.tagline);

  return {
    result: teaserContent,
    updatedContext: {
      ...context,
      teaserContent,
      previousResults: { ...context.previousResults, 'cinematic-teaser': teaserContent }
    }
  };
}

/**
 * Execute Thumbnail Designer Agent
 */
async function executeThumbnailDesigner(
  context: AgentContext
): Promise<{ result: any; updatedContext: AgentContext }> {
  const ThumbnailSchema = z.object({
    titleOptions: z.array(z.string()).describe('5 click-worthy titles, each under 70 characters'),
    thumbnails: z.array(z.object({
      concept: z.string().describe('Short name of the thumbnail idea'),
      prompt: z.string().describe('Detailed image-generation prompt (40-80 words): subject, expression, composition, background, lighting. No text in the image.'),
      textOverlay: z.string().describe('2-5 word text to place on the thumbnail'),
      style: z.enum(MEDIA_STYLE_IDS).describe('Visual style preset'),
      aspectRatio: z.enum(['16:9', '9:16', '1:1']).describe('16:9 for YouTube, 9:16 for Shorts/Reels/TikTok covers, 1:1 for feeds'),
      why: z.string().describe('Why this thumbnail earns the click'),
    })).describe('3 distinct thumbnail concepts'),
    colorPalette: z.array(z.string()).describe('3-5 hex colors that suit the brand and stand out in the feed'),
    notes: z.string().describe('Short advice on face, contrast and text placement'),
  });

  const prompt = `You are the Thumbnail Designer of CreatorAI - you design thumbnails and titles that earn the click.

${CREATOR_PLATFORM_CONTEXT}

CONTENT BRIEF / SCRIPT:
${context.storyBrief}

CONTENT CONTEXT:
${JSON.stringify(context.storyContext || {}, null, 2)}

ASSET GRAPH (people, brands, assets):
${JSON.stringify(context.knowledgeGraph || {}, null, 2)}

HOOKS AND CLIPS ALREADY WRITTEN:
${JSON.stringify({ suggestions: context.suggestions || {}, clips: context.teaserContent || {} }, null, 2).slice(0, 6000)}

YOUR TASK:
1. Write 5 title options that promise a clear payoff without clickbait the video cannot deliver
2. Design 3 distinct thumbnail concepts that use the real people, products and moments from this content
3. Write image prompts WITHOUT any text in the image; the text overlay is added separately in the Photo Studio
4. Pick an aspect ratio per concept for its target platform, and a color palette

Every concept is a draft the creator will edit in the Photo Studio.`;

  const { object, success } = await safeGenerateObject(
    prompt,
    ThumbnailSchema,
    { model: 'flash', timeout: AGENT_TIMEOUT, maxRetries: MAX_RETRIES, apiKey: context.apiKey }
  );

  const result = success && object ? object : createFallbackResponse('thumbnail-designer');
  return {
    result,
    updatedContext: {
      ...context,
      previousResults: { ...context.previousResults, 'thumbnail-designer': result }
    }
  };
}

// ============================================================================
// MAIN EXECUTOR
// ============================================================================

/**
 * Execute a specific agent with the given context
 * This is the main entry point - same interface as original for compatibility
 */
export async function executeAgentWithAISDK(
  agentType: string,
  context: AgentContext
): Promise<{ result: any; updatedContext: AgentContext }> {
  // Input validation
  if (!context) {
    throw new Error('Agent context is required');
  }

  // Validate storyBrief for agents that need it
  const needsStoryBrief = ['story-intelligence', 'knowledge-graph', 'temporal-reasoning',
                           'continuity-validator', 'creative-coauthor', 'intelligent-recall',
                           'cinematic-teaser', 'thumbnail-designer'];

  if (needsStoryBrief.includes(agentType)) {
    if (!context.storyBrief || typeof context.storyBrief !== 'string' || context.storyBrief.trim().length === 0) {
      throw new Error(`Agent '${agentType}' requires a non-empty storyBrief in context`);
    }
  }

  // Start logging execution
  const executionId = agentLogger.startExecution(agentType, context.workflowId, {
    storyBrief: context.storyBrief?.substring(0, 200) + '...',
    hasManuscript: !!context.manuscript,
    previousAgents: Object.keys(context.previousResults || {}),
  });

  log.debug(`Executing agent: ${agentType}`, { executionId });
  const startTime = Date.now();

  try {
    let result: { result: any; updatedContext: AgentContext };

    switch (agentType) {
      case 'story-intelligence':
        result = await executeStoryIntelligence(context);
        break;
      case 'knowledge-graph':
        result = await executeKnowledgeGraph(context);
        break;
      case 'temporal-reasoning':
        result = await executeTemporalReasoning(context);
        break;
      case 'continuity-validator':
        result = await executeContinuityValidator(context);
        break;
      case 'creative-coauthor':
        result = await executeCreativeCoAuthor(context);
        break;
      case 'intelligent-recall':
        result = await executeIntelligentRecall(context);
        break;
      case 'cinematic-teaser':
        result = await executeCinematicTeaser(context);
        break;
      case 'thumbnail-designer':
        result = await executeThumbnailDesigner(context);
        break;
      default:
        throw new Error(`Unknown agent type: ${agentType}`);
    }

    const elapsed = Date.now() - startTime;

    // Log success
    agentLogger.endExecution(executionId, 'success', result.result, undefined, MODEL_IDS.flash);
    log.info(`Agent ${agentType} completed`, { duration: elapsed, executionId });

    return result;
  } catch (error) {
    const elapsed = Date.now() - startTime;

    // Log error
    agentLogger.endExecution(executionId, 'error', undefined, error as Error);
    log.error(`Agent ${agentType} failed`, error as Error, { duration: elapsed, executionId });

    // Return fallback instead of throwing (graceful degradation)
    const fallback = createFallbackResponse(agentType);
    agentLogger.endExecution(executionId, 'fallback', fallback);

    return {
      result: { ...fallback, _error: (error as Error).message },
      updatedContext: {
        ...context,
        previousResults: { ...context.previousResults, [agentType]: fallback }
      }
    };
  }
}

/**
 * Execute a full workflow with all agents in sequence
 */
export async function executeFullWorkflowWithAISDK(
  storyBrief: string,
  manuscript?: string,
  selectedAgents?: string[]
): Promise<{
  results: Record<string, any>;
  context: AgentContext;
  success: boolean;
  errors: string[];
}> {
  const allAgents = selectedAgents || [
    'story-intelligence',
    'knowledge-graph',
    'temporal-reasoning',
    'continuity-validator',
    'creative-coauthor',
    'intelligent-recall',
    'cinematic-teaser',
    'thumbnail-designer'
  ];

  let context: AgentContext = {
    storyBrief,
    manuscript,
    previousResults: {}
  };

  const results: Record<string, any> = {};
  const errors: string[] = [];

  for (const agentType of allAgents) {
    try {
      console.log(`[AI SDK Executor] Executing agent: ${agentType}`);
      const { result, updatedContext } = await executeAgentWithAISDK(agentType, context);

      // Check if result contains an error marker
      if (result._error) {
        errors.push(`${agentType}: ${result._error}`);
      }

      results[agentType] = result;
      context = updatedContext;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[AI SDK Executor] Error in ${agentType}:`, error);
      errors.push(`${agentType}: ${errorMsg}`);
      results[agentType] = { error: errorMsg };
    }
  }

  return {
    results,
    context,
    success: errors.length === 0,
    errors
  };
}
