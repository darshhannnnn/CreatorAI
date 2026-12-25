import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';
import { ensureCoreWorkflowAgents } from '@/lib/workflow-core';

/** Repair an existing workflow in place without discarding any completed agent output. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    if (!/^[a-f\d]{24}$/i.test(id)) return NextResponse.json({ error: 'Invalid workflow ID' }, { status: 400 });

    await connectDB();
    const workflow = await ScriptWorkflow.findOne({ _id: id, userId });
    if (!workflow) return NextResponse.json({ error: 'Workflow not found' }, { status: 404 });
    if (workflow.studioKind) {
      return NextResponse.json({ error: 'Studio drafts keep their focused one-card workspace' }, { status: 400 });
    }

    const canvas = ensureCoreWorkflowAgents({
      brief: workflow.brief || '',
      inputs: workflow.inputs,
      existingNodes: workflow.nodes,
      existingEdges: workflow.edges,
    });
    const retainedCompletedNodes = (workflow.progress?.completedNodes || [])
      .filter((nodeId: string) => canvas.nodes.some((node) => node.id === nodeId));

    const progress = {
      ...(workflow.progress || {}),
      completedNodes: retainedCompletedNodes,
      totalNodes: canvas.nodes.length,
    };
    const restoredWorkflow = await ScriptWorkflow.findOneAndUpdate(
      { _id: id, userId },
      { $set: { nodes: canvas.nodes, edges: canvas.edges, progress } },
      { new: true },
    );

    return NextResponse.json({
      success: true,
      workflow: restoredWorkflow,
      addedCoreAgentTypes: canvas.addedCoreAgentTypes,
    });
  } catch (error) {
    console.error('Restore core workflow agents error:', error);
    return NextResponse.json({ error: 'Failed to restore core workflow agents' }, { status: 500 });
  }
}
