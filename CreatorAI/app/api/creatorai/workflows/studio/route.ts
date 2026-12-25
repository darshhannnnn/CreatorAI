/**
 * PATCH /api/creatorai/workflows/studio
 *
 * Saves the Photo or Video Studio project for one agent node (node.data.studio), so creator
 * edits to scenes, captions, images and thumbnails survive reloads.
 * Body: { workflowId, nodeId, studio: object }  (max 200 KB of JSON)
 */

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';

const MAX_STUDIO_BYTES = 200 * 1024;

export async function PATCH(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { workflowId, nodeId, studio } = await request.json();
    if (typeof workflowId !== 'string' || typeof nodeId !== 'string' || !studio || typeof studio !== 'object' || Array.isArray(studio)) {
      return NextResponse.json({ error: 'workflowId, nodeId and a studio object are required' }, { status: 400 });
    }
    if (JSON.stringify(studio).length > MAX_STUDIO_BYTES) {
      return NextResponse.json({ error: 'Studio project is too large' }, { status: 413 });
    }

    await connectDB();
    const saved = { ...studio, updatedAt: new Date().toISOString() };
    const result = await ScriptWorkflow.updateOne(
      { _id: workflowId, userId, 'nodes.id': nodeId },
      { $set: { 'nodes.$.data.studio': saved } }
    );
    if (!result.matchedCount) {
      return NextResponse.json({ error: 'Workflow or node not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, studio: saved });
  } catch (error) {
    console.error('Studio save error:', error);
    return NextResponse.json({ error: 'Failed to save studio project' }, { status: 500 });
  }
}
