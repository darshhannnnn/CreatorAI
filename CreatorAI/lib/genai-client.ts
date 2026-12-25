/**
 * Google Gen AI backend selection for CreatorAI.
 *
 * Vertex AI (GOOGLE_GENAI_USE_VERTEXAI=true): requests are billed to the Google Cloud project
 * (including the $300 trial credit). Authentication is Application Default Credentials:
 *   - local:  gcloud auth application-default login
 *   - server: GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json, or GCP_SA_KEY with the JSON content
 * Per-user API keys are ignored in this mode.
 *
 * Gemini Developer API (default): uses an AI Studio API key. Since March 2026 the Google Cloud
 * trial credit does not apply to these keys, so they run on the free tier unless billing is enabled.
 */

import { writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

export const VERTEX = {
  enabled: process.env.GOOGLE_GENAI_USE_VERTEXAI === 'true',
  project: process.env.GOOGLE_CLOUD_PROJECT || '',
  // Gemini 3.x text models are served from the global endpoint
  location: process.env.GOOGLE_CLOUD_LOCATION || 'global',
  // Veo and image models are regional
  mediaLocation: process.env.GOOGLE_CLOUD_MEDIA_LOCATION || 'us-central1',
} as const;

export function isVertexEnabled(): boolean {
  return VERTEX.enabled;
}

let credentialsPrepared = false;

/**
 * Serverless hosts (e.g. Vercel) have no gcloud login. When GCP_SA_KEY holds a service-account
 * JSON, write it to a temp file and point ADC at it. Runs once per process.
 */
export function prepareVertexCredentials(): void {
  if (credentialsPrepared || !VERTEX.enabled) return;
  credentialsPrepared = true;
  const inlineKey = process.env.GCP_SA_KEY;
  if (inlineKey && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    const keyPath = path.join(os.tmpdir(), 'creatorai-gcp-sa-key.json');
    writeFileSync(keyPath, inlineKey, { mode: 0o600 });
    process.env.GOOGLE_APPLICATION_CREDENTIALS = keyPath;
  }
}

function assertVertexConfig(): void {
  if (!VERTEX.project) {
    throw new Error('GOOGLE_CLOUD_PROJECT is required when GOOGLE_GENAI_USE_VERTEXAI=true');
  }
}

const clients = new Map<string, GoogleGenAI>();

/**
 * Gen AI SDK client. On Vertex the API key is ignored and ADC is used.
 * Use `media: true` for Veo and image models, which need a regional endpoint.
 */
export function getGenAIClient(options: { apiKey?: string | null; media?: boolean } = {}): GoogleGenAI {
  if (VERTEX.enabled) {
    assertVertexConfig();
    prepareVertexCredentials();
    const location = options.media ? VERTEX.mediaLocation : VERTEX.location;
    const cacheKey = `vertex:${location}`;
    if (!clients.has(cacheKey)) {
      clients.set(cacheKey, new GoogleGenAI({ vertexai: true, project: VERTEX.project, location }));
    }
    return clients.get(cacheKey)!;
  }

  const apiKey = options.apiKey || process.env.GOOGLE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('No Gemini API key available. Add GOOGLE_GEMINI_API_KEY or enable Vertex AI.');
  }
  const cacheKey = `key:${apiKey}`;
  if (!clients.has(cacheKey)) {
    clients.set(cacheKey, new GoogleGenAI({ apiKey }));
  }
  return clients.get(cacheKey)!;
}
