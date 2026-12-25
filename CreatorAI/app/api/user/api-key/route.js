import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import {
  hasUserGeminiKey,
  saveUserGeminiKey,
  deleteUserGeminiKey,
} from '@/lib/api-key-utils';
import { MODEL_IDS } from '@/lib/model-config';
import { isVertexEnabled } from '@/lib/genai-client';

/**
 * GET /api/user/api-key
 * Check whether the logged-in user has a stored Gemini API key.
 * Returns { hasKey: boolean } – never returns the actual key.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Vertex AI uses the server's Google Cloud credentials, so users need no key
  if (isVertexEnabled()) {
    return NextResponse.json({ hasKey: true, backend: 'vertex' });
  }

  // If a server-level env var key is set, skip the per-user key check
  const envKey = process.env.GOOGLE_GEMINI_API_KEY || process.env.GEMINI_API_KEY || '';
  if (envKey) {
    return NextResponse.json({ hasKey: true });
  }

  const hasKey = await hasUserGeminiKey(session);
  return NextResponse.json({ hasKey });
}

/**
 * POST /api/user/api-key
 * Store a Gemini API key for the logged-in user.
 * Body: { apiKey: string }
 *
 * Validates the key by making a lightweight test call before saving.
 */
export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { apiKey } = body;
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 10) {
    return NextResponse.json(
      { error: 'A valid API key is required' },
      { status: 400 }
    );
  }

  const trimmedKey = apiKey.trim();

  // Validate key by making a tiny test request to Gemini
  try {
    const { GoogleGenAI } = await import('@google/genai');
    const testClient = new GoogleGenAI({ apiKey: trimmedKey });
    const result = await testClient.models.generateContent({ model: MODEL_IDS.flash, contents: 'Say "OK"' });
    const text = result.text;
    if (!text) throw new Error('Empty response');
  } catch (err) {
    console.error('[api-key] Validation failed:', err?.message);
    return NextResponse.json(
      { error: 'Invalid API key – could not authenticate with Google Gemini' },
      { status: 422 }
    );
  }

  // Key is valid – encrypt & store
  await saveUserGeminiKey(session.user.email, trimmedKey);

  return NextResponse.json({ success: true, message: 'API key saved securely' });
}

/**
 * DELETE /api/user/api-key
 * Remove the logged-in user's stored Gemini API key.
 */
export async function DELETE() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  await deleteUserGeminiKey(session.user.email);
  return NextResponse.json({ success: true, message: 'API key removed' });
}
