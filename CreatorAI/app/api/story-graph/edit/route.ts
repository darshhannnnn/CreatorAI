/**
 * POST /api/story-graph/edit
 *
 * Natural-language edits to a workflow's asset graph, e.g.
 * "Add the drone B-roll to the intro segment" or "Remove the sponsor from the CTA".
 * The Graph Editor agent applies only the requested change with graph tools.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';
import { getUserGeminiKey } from '@/lib/api-key-utils';
import { editGraphWithTools } from '@/lib/agents/graph-editor';

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { workflowId, instruction } = await request.json();
    if (!workflowId || typeof instruction !== 'string' || !instruction.trim()) {
      return NextResponse.json({ error: 'workflowId and instruction are required' }, { status: 400 });
    }

    await connectDB();
    const owned = await ScriptWorkflow.exists({ _id: workflowId, userId: (session.user as { id?: string }).id });
    if (!owned) {
      return NextResponse.json({ error: 'Workflow not found' }, { status: 404 });
    }

    const result = await editGraphWithTools({
      workflowId,
      instruction: instruction.trim().slice(0, 4000),
      apiKey: await getUserGeminiKey(session),
    });

    if (result.mode === 'unavailable') {
      return NextResponse.json({ error: result.summary }, { status: 503 });
    }
    return NextResponse.json(result, { status: result.success ? 200 : 500 });
  } catch (error) {
    console.error('Graph edit error:', error);
    return NextResponse.json({ error: 'Failed to edit graph' }, { status: 500 });
  }
}
