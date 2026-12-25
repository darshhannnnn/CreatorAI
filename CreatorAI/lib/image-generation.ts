/**
 * Image generation with Gemini image models (thumbnails, visual references, B-roll stills).
 * Works on Vertex AI (ADC) and the Gemini API; tries IMAGE_MODELS in order.
 */

import { getGenAIClient } from '@/lib/genai-client';
import { IMAGE_MODELS, isModelUnavailableError } from '@/lib/model-config';
import { SAFETY_SETTINGS, assertGenAIResponseAllowed, isSafetyBlockedError } from '@/lib/safety';

export const IMAGE_ASPECT_RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4', '4:5', '5:4', '3:2', '2:3', '21:9'] as const;
export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];

export interface GeneratedImage {
  data: Buffer;
  mimeType: string;
  model: string;
  /** Text the model returned next to the image, if any */
  note?: string;
}

export async function generateImage(params: {
  prompt: string;
  aspectRatio?: ImageAspectRatio;
  apiKey?: string | null;
  /** 'pro' tries the higher-quality model first */
  quality?: 'standard' | 'pro';
  /** Edit this image according to the prompt instead of generating from scratch */
  sourceImage?: { data: Buffer; mimeType: string };
}): Promise<GeneratedImage> {
  const client = getGenAIClient({ apiKey: params.apiKey });
  const models = params.quality === 'pro' ? [...IMAGE_MODELS].reverse() : IMAGE_MODELS;
  const contents = params.sourceImage
    ? [{
        role: 'user',
        parts: [
          { inlineData: { data: params.sourceImage.data.toString('base64'), mimeType: params.sourceImage.mimeType } },
          { text: params.prompt },
        ],
      }]
    : params.prompt;
  let lastError: unknown;

  for (const model of models) {
    try {
      const response = await client.models.generateContent({
        model,
        contents,
        config: {
          responseModalities: ['IMAGE', 'TEXT'],
          safetySettings: SAFETY_SETTINGS as never,
          imageConfig: { aspectRatio: params.aspectRatio ?? '16:9' },
        },
      });

      assertGenAIResponseAllowed(response as never);
      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const image = parts.find((part) => part.inlineData?.data)?.inlineData;
      if (!image?.data) {
        lastError = new Error(`${model} returned no image`);
        continue;
      }
      const note = parts.map((part) => part.text).filter(Boolean).join(' ').trim();
      return {
        data: Buffer.from(image.data, 'base64'),
        mimeType: image.mimeType || 'image/png',
        model,
        ...(note ? { note } : {}),
      };
    } catch (error) {
      lastError = error;
      if (isSafetyBlockedError(error) || !isModelUnavailableError(error)) throw error;
      console.warn(`[image-generation] ${model} unavailable, trying next model`);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Image generation failed');
}
