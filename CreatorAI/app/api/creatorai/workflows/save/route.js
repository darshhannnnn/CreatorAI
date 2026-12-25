import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';
import { ensureCoreWorkflowAgents } from '@/lib/workflow-core';

// GET a single workflow by ID
export async function GET(req) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    await connectDB();

    const { searchParams } = new URL(req.url);
    const workflowId = searchParams.get('id');

    if (!workflowId) {
      return NextResponse.json(
        { error: 'Workflow ID is required' },
        { status: 400 }
      );
    }

    const workflow = await ScriptWorkflow.findOne({
      _id: workflowId,
      userId: session.user.id
    });

    if (!workflow) {
      return NextResponse.json(
        { error: 'Workflow not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      workflow
    });
  } catch (error) {
    console.error('Error fetching workflow:', error);
    return NextResponse.json(
      { error: 'Failed to fetch workflow' },
      { status: 500 }
    );
  }
}

export async function PUT(req) {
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
    const { workflowId, updates = {} } = body;

    if (!workflowId) {
      return NextResponse.json(
        { error: 'Workflow ID is required' },
        { status: 400 }
      );
    }

    const existingWorkflow = await ScriptWorkflow.findOne({ _id: workflowId, userId: session.user.id });
    if (!existingWorkflow) {
      return NextResponse.json(
        { error: 'Workflow not found' },
        { status: 404 }
      );
    }
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
      return NextResponse.json({ error: 'Updates must be an object' }, { status: 400 });
    }

    const requestedNodes = Array.isArray(updates.nodes) ? updates.nodes : existingWorkflow.nodes;
    const requestedEdges = Array.isArray(updates.edges) ? updates.edges : existingWorkflow.edges;

    // Standalone studios deliberately have one focused agent card. Only general
    // end-to-end workflows are normalized to the seven core-agent canvas.
    const canvas = existingWorkflow.studioKind
      ? { nodes: requestedNodes, edges: requestedEdges }
      : ensureCoreWorkflowAgents({
          brief: updates.brief ?? existingWorkflow.brief,
          inputs: updates.inputs ?? existingWorkflow.inputs,
          existingNodes: requestedNodes,
          existingEdges: requestedEdges,
        });
    const completedNodes = Array.isArray(updates.progress?.completedNodes)
      ? updates.progress.completedNodes
      : (existingWorkflow.progress?.completedNodes || []);
    const normalizedUpdates = {
      ...updates,
      nodes: canvas.nodes,
      edges: canvas.edges,
      progress: {
        ...(existingWorkflow.progress || {}),
        ...(updates.progress || {}),
        completedNodes: completedNodes.filter((nodeId) => canvas.nodes.some((node) => node.id === nodeId)),
        totalNodes: canvas.nodes.length,
      },
      updatedAt: new Date(),
    };
    const workflow = await ScriptWorkflow.findOneAndUpdate(
      { _id: workflowId, userId: session.user.id },
      normalizedUpdates,
      { new: true }
    );

    return NextResponse.json({
      success: true,
      workflow
    });
  } catch (error) {
    console.error('Error updating workflow:', error);
    return NextResponse.json(
      { error: 'Failed to update workflow' },
      { status: 500 }
    );
  }
}

export async function DELETE(req) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    await connectDB();

    const { searchParams } = new URL(req.url);
    const workflowId = searchParams.get('id');

    if (!workflowId) {
      return NextResponse.json(
        { error: 'Workflow ID is required' },
        { status: 400 }
      );
    }

    const result = await ScriptWorkflow.deleteOne({
      _id: workflowId,
      userId: session.user.id
    });

    if (result.deletedCount === 0) {
      return NextResponse.json(
        { error: 'Workflow not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true
    });
  } catch (error) {
    console.error('Error deleting workflow:', error);
    return NextResponse.json(
      { error: 'Failed to delete workflow' },
      { status: 500 }
    );
  }
}
