/**
 * Content guardrails for every model call, using the built-in Gemini / Vertex AI safety filters.
 *
 * - Text and image models: safetySettings block harassment, hate speech, sexually explicit and
 *   dangerous content at SAFETY_THRESHOLD (default BLOCK_MEDIUM_AND_ABOVE), on prompts and outputs.
 * - Veo: personGeneration limits people to adults, and responsible-AI filtered results are reported.
 *
 * A blocked request raises SafetyBlockedError. Callers must not retry it or fall back to another model.
 */

export const SAFETY_CATEGORIES = [
  'HARM_CATEGORY_HARASSMENT',
  'HARM_CATEGORY_HATE_SPEECH',
  'HARM_CATEGORY_SEXUALLY_EXPLICIT',
  'HARM_CATEGORY_DANGEROUS_CONTENT',
] as const;

const THRESHOLDS = ['BLOCK_LOW_AND_ABOVE', 'BLOCK_MEDIUM_AND_ABOVE', 'BLOCK_ONLY_HIGH'] as const;
type SafetyThreshold = (typeof THRESHOLDS)[number];

export const SAFETY_THRESHOLD: SafetyThreshold = (THRESHOLDS as readonly string[]).includes(process.env.SAFETY_THRESHOLD || '')
  ? (process.env.SAFETY_THRESHOLD as SafetyThreshold)
  : 'BLOCK_MEDIUM_AND_ABOVE';

export const SAFETY_SETTINGS = SAFETY_CATEGORIES.map((category) => ({ category, threshold: SAFETY_THRESHOLD }));

/** Veo: generate adults only, never children. */
export const VIDEO_PERSON_GENERATION = 'allow_adult';

export const SAFETY_BLOCK_MESSAGE =
  'This request was blocked by the content safety filters. Please rephrase it and avoid harmful, hateful, sexual or dangerous content.';

export class SafetyBlockedError extends Error {
  readonly reason: string;
  constructor(reason: string) {
    super(`${SAFETY_BLOCK_MESSAGE} (${reason})`);
    this.name = 'SafetyBlockedError';
    this.reason = reason;
  }
}

export function isSafetyBlockedError(error: unknown): error is SafetyBlockedError {
  return error instanceof SafetyBlockedError || (error as Error | null)?.name === 'SafetyBlockedError';
}

// Gen AI SDK finish / block reasons that mean the safety filters stopped the response
const BLOCK_REASONS = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'IMAGE_SAFETY', 'IMAGE_PROHIBITED_CONTENT', 'OTHER_SAFETY']);

/** Throw SafetyBlockedError when a Gen AI SDK response was blocked. */
export function assertGenAIResponseAllowed(response: {
  promptFeedback?: { blockReason?: string };
  candidates?: Array<{ finishReason?: string }>;
}): void {
  const promptBlock = response.promptFeedback?.blockReason;
  if (promptBlock) throw new SafetyBlockedError(`prompt: ${promptBlock}`);
  const finish = response.candidates?.[0]?.finishReason;
  if (finish && BLOCK_REASONS.has(finish)) throw new SafetyBlockedError(`response: ${finish}`);
}

/** Throw SafetyBlockedError when an AI SDK result stopped on the content filter. */
export function assertAISDKResultAllowed(result: { finishReason?: string }): void {
  if (result.finishReason === 'content-filter') throw new SafetyBlockedError('response: content-filter');
}

/** Convert AI SDK errors caused by the content filter (e.g. no object generated) into SafetyBlockedError. */
export function toSafetyError(error: unknown): SafetyBlockedError | null {
  if (isSafetyBlockedError(error)) return error;
  const err = error as { finishReason?: string; message?: string } | null;
  if (err?.finishReason === 'content-filter') return new SafetyBlockedError('response: content-filter');
  if (/\b(SAFETY|PROHIBITED_CONTENT|blocked due to safety)\b/.test(err?.message || '')) {
    return new SafetyBlockedError('response: safety');
  }
  return null;
}

/** Veo reports filtered videos instead of failing; turn that into SafetyBlockedError. */
export function assertVideoResponseAllowed(response: {
  raiMediaFilteredCount?: number;
  raiMediaFilteredReasons?: string[];
  generatedVideos?: unknown[];
} | undefined): void {
  if (response?.raiMediaFilteredCount && !response.generatedVideos?.length) {
    throw new SafetyBlockedError(`video: ${(response.raiMediaFilteredReasons || ['filtered']).join('; ')}`);
  }
}
