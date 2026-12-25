import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { getFlashModel } from '@/lib/gemini';
import { getUserGeminiKey } from '@/lib/api-key-utils';
import { isSafetyBlockedError, SAFETY_BLOCK_MESSAGE } from '@/lib/safety';

// Inline media requests to Gemini are limited to about 20 MB.
const MAX_BYTES = 19 * 1024 * 1024;

const FOOTAGE_PROMPT = `You are the footage logger of CreatorAI. Watch and listen to this raw creator footage.

Write a FOOTAGE LOG in plain text with these sections:

TRANSCRIPT
One line per spoken segment: [mm:ss-mm:ss] what is said, word for word.

SHOTS
One line per shot: [mm:ss-mm:ss] framing, subject, setting, lighting, on-screen action.

FLAGS
One line per issue or opportunity, each starting with a tag:
- HOOK: a moment that would make a strong opening
- RETAKE: a flub, false start, repeated line or unusable take
- B-ROLL: a moment that needs or offers cut-away footage
- CLIP: a self-contained moment that works as a short-form clip
- AUDIO: noise, clipping or silence problems

SUMMARY
Two sentences on what the footage covers and its overall usability.

Use exact timestamps from the media. Do not invent content that is not in the footage.`;

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 });
  }
  if (!/^(video|audio)\//.test(file.type)) {
    return NextResponse.json({ success: false, error: 'Upload a video or audio file' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ success: false, error: 'Footage must be under 19 MB. Trim or compress the clip and try again.' }, { status: 413 });
  }

  try {
    const apiKey = await getUserGeminiKey(session);
    const data = Buffer.from(await file.arrayBuffer()).toString('base64');
    const model = getFlashModel(180000, apiKey || undefined);
    const result = await model.generateContent([
      { inlineData: { data, mimeType: file.type } },
      { text: FOOTAGE_PROMPT },
    ]);
    const log = result.response.text().trim();

    return NextResponse.json({
      success: true,
      text: log,
      fileType: file.type.startsWith('video/') ? 'video' : 'audio',
      fileName: file.name,
      charCount: log.length,
      wordCount: log.split(/\s+/).filter(Boolean).length,
    });
  } catch (error) {
    if (isSafetyBlockedError(error)) {
      return NextResponse.json({ success: false, status: 'blocked_by_safety', error: SAFETY_BLOCK_MESSAGE }, { status: 422 });
    }
    console.error('Footage analysis error:', error);
    return NextResponse.json({ success: false, error: 'Could not analyze the footage' }, { status: 500 });
  }
}
