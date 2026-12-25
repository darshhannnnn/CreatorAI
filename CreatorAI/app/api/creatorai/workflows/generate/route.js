import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';
import { createCreatorAI } from '@/lib/creatorai';
import { getUserGeminiKey } from '@/lib/api-key-utils';

const BRIEF_LIMIT = 49000;

function withAttachments(brief, inputs) {
  const sections = (inputs || [])
    .filter((input) => input.extractedText)
    .map((input) => {
      const label = input.type === 'video' || input.type === 'audio' ? 'RAW FOOTAGE LOG' : 'ATTACHED SCRIPT / DOCUMENT';
      return `--- ${label}: ${input.fileName} ---\n${input.extractedText}`;
    });
  if (!sections.length) return brief;
  return `${brief}\n\n${sections.join('\n\n')}`.slice(0, BRIEF_LIMIT);
}

export async function POST(req) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    await connectDB();

    const body = await req.json();
    const { brief, inputs } = body;

    if (!brief) {
      return NextResponse.json(
        { error: 'Brief is required' },
        { status: 400 }
      );
    }

    // Get user's personal API key (falls back to env var)
    const apiKey = await getUserGeminiKey(session);
    const creatorAI = createCreatorAI(apiKey);

    // Agents read the brief, so attached scripts and footage logs travel inside it.
    // Raw base64 media is dropped so the workflow document stays small.
    const fullBrief = withAttachments(brief, inputs);
    const leanInputs = (inputs || []).map(({ base64Data, content, ...input }) => input);

    // Generate workflow using Gemini
    const { workflow, reasoning } = await creatorAI.generateWorkflow(
      { brief: fullBrief, inputs: leanInputs },
      session.user.id
    );

    // Save to database
    const savedWorkflow = await ScriptWorkflow.create(workflow);

    return NextResponse.json({
      success: true,
      workflow: savedWorkflow,
      reasoning
    });
  } catch (error) {
    console.error('Error generating workflow:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to generate workflow' },
      { status: 500 }
    );
  }
}
