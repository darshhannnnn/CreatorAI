/**
 * POST /api/story-graph/clear
 * 
 * Clears graph data from Neo4j
 * Pass workflowId in request body to clear only that workflow's data
 */

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { clearGraph } from '@/lib/agents/story-knowledge-graph';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const workflowId = body.workflowId;

    if (typeof workflowId !== 'string') {
      return NextResponse.json({ error: 'workflowId is required' }, { status: 400 });
    }
    await connectDB();
    if (!(await ScriptWorkflow.exists({ _id: workflowId, userId: (session.user as { id?: string }).id }))) {
      return NextResponse.json({ error: 'Workflow not found' }, { status: 404 });
    }

    await clearGraph(workflowId);

    return NextResponse.json({
      success: true,
      message: `Graph data cleared for workflow ${workflowId}`
    });
  } catch (error) {
    console.error('Clear graph error:', error);
    return NextResponse.json(
      {
        error: 'Failed to clear graph',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
