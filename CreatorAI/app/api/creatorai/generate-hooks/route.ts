import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { getUserGeminiKey } from '@/lib/api-key-utils';
import { safeGenerateObject, z } from '@/lib/ai-provider';

const PLATFORMS = new Set(['instagram', 'facebook', 'youtube-shorts', 'tiktok']);
const ENERGY = {
  1: 'Helpful: clear, useful, credible, and direct. Avoid hype.',
  2: 'Bold: lead with curiosity, a surprising perspective, or a confident opinion without exaggerating.',
  3: 'Viral / Extreme: punchy, emotionally immediate, and scroll-stopping, while staying truthful and safe.',
};

const hookSchema = z.object({
  hooks: z.array(z.string().trim().min(8).max(180)).length(5),
});

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json();
    const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
    const platform = typeof body.platform === 'string' && PLATFORMS.has(body.platform) ? body.platform : 'instagram';
    const energy = Number(body.energy);

    if (!topic || topic.length > 600) {
      return NextResponse.json({ error: 'Enter a topic between 1 and 600 characters.' }, { status: 400 });
    }
    if (![1, 2, 3].includes(energy)) {
      return NextResponse.json({ error: 'Choose a valid hook energy level.' }, { status: 400 });
    }

    const prompt = `You are CreatorAI's social-content hook writer. Generate exactly five distinct opening hooks for a ${platform} post or video.

Topic: ${topic}
Energy: ${ENERGY[energy as 1 | 2 | 3]}

Rules:
- Each hook is a single sentence, 8 to 180 characters.
- Make each option meaningfully different from the others.
- Do not add numbering, quotation marks, hashtags, markdown, fake statistics, guarantees, or unsupported claims.
- Do not use manipulative, unsafe, or deceptive phrasing.
- Return only the five hooks in the requested structured format.`;

    const { object, success, error } = await safeGenerateObject(prompt, hookSchema, {
      model: 'flash',
      apiKey: (await getUserGeminiKey(session)) || undefined,
      temperature: 0.9,
      timeout: 30_000,
      maxRetries: 1,
    });
    if (!success || !object) throw new Error(error || 'Could not generate hooks');

    return NextResponse.json({ hooks: object.hooks, platform, energy });
  } catch (error) {
    console.error('Hook generation failed:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not generate hooks' }, { status: 500 });
  }
}
