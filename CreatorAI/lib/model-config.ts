/**
 * Gemini model routing for CreatorAI.
 *
 * - reasoning: planning tasks (workflow generation, workflow strategy). Runs with high thinking.
 * - flash: every other task (agents, assistants, editor, graph edits).
 * - video / image: Veo and Gemini image models, tried in order.
 *
 * Backend (see lib/genai-client.ts): Vertex AI with ADC when GOOGLE_GENAI_USE_VERTEXAI=true,
 * otherwise the Gemini Developer API with an AI Studio key (free tier unless billing is enabled).
 *
 * Verified on 2026-10-03:
 * - Vertex AI (project with trial credit): gemini-3.8-flash, gemini-3.6-flash, gemini-3.5-flash-lite and
 *   gemini-3.1-pro-preview pass text, structured output and high thinking at location "global".
 *   gemini-3.1-flash-image and gemini-3-pro-image generate images at "global".
 *   veo-3.1-fast-generate-001 generates video at "us-central1" and returns the bytes inline.
 *   imagen-4.0-fast-generate-001 returns 404.
 * - Gemini Developer API free tier: flash models work (20 requests per day per model);
 *   gemini-3.1-pro-preview returns 429 (no Pro quota).
 */

import { SAFETY_SETTINGS } from '@/lib/safety';

const USE_VERTEX = process.env.GOOGLE_GENAI_USE_VERTEXAI === 'true';

export const MODEL_IDS = {
  flash: process.env.GEMINI_FLASH_MODEL || 'gemini-3.6-flash',
  flashFallback: process.env.GEMINI_FLASH_FALLBACK_MODEL || 'gemini-3.5-flash-lite',
  // Pro needs a billed project; on the free tier a high-thinking flash model plans instead
  reasoning: process.env.GEMINI_REASONING_MODEL || (USE_VERTEX ? 'gemini-3.1-pro-preview' : 'gemini-3.8-flash'),
  reasoningFallback: process.env.GEMINI_REASONING_FALLBACK_MODEL || (USE_VERTEX ? 'gemini-3.8-flash' : 'gemini-3.6-flash'),
} as const;

export const VIDEO_MODELS: string[] = process.env.VEO_MODELS?.split(',').map((m) => m.trim()).filter(Boolean)
  ?? (USE_VERTEX
    ? ['veo-3.1-fast-generate-001', 'veo-3.1-generate-001', 'veo-3.1-fast-generate-preview']
    : ['veo-3.1-fast-generate-preview', 'veo-3.1-generate-preview', 'veo-3.1-lite-generate-preview']);

export const IMAGE_MODELS: string[] = process.env.IMAGE_MODELS?.split(',').map((m) => m.trim()).filter(Boolean)
  ?? ['gemini-3.1-flash-image', 'gemini-3-pro-image'];

export type ModelTier = 'flash' | 'reasoning';

export function getModelChain(tier: ModelTier): string[] {
  const chain = tier === 'reasoning'
    ? [MODEL_IDS.reasoning, MODEL_IDS.reasoningFallback]
    : [MODEL_IDS.flash, MODEL_IDS.flashFallback];
  return [...new Set(chain)];
}

/** AI SDK provider options per tier: safety filters always, high thinking for reasoning. */
export function getProviderOptions(tier: ModelTier) {
  const options = {
    safetySettings: SAFETY_SETTINGS,
    ...(tier === 'reasoning' ? { thinkingConfig: { thinkingLevel: 'high' as const, includeThoughts: false } } : {}),
  };
  // The Vertex provider reads `vertex` options, the Gemini API provider reads `google`
  return { google: options, vertex: options };
}

/**
 * True when another model may succeed: overload (503), missing quota (429)
 * or a model that is not available to this project (404).
 */
export function isModelUnavailableError(error: unknown): boolean {
  // AI SDK errors carry statusCode, Gen AI SDK errors carry status
  const err = error as { statusCode?: number; status?: number; message?: string } | null;
  const status = err?.statusCode ?? err?.status;
  if (status === 429 || status === 503 || status === 404) return true;
  const message = (err?.message || '').toLowerCase();
  return ['high demand', 'overloaded', 'quota', 'unavailable', 'no longer available', 'not found'].some(
    (fragment) => message.includes(fragment)
  );
}
