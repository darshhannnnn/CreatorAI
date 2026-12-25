/**
 * PATCH /api/creatorai/workflows/clip-edits
 *
 * Saves a creator's edits to one clip of the Short-Form Clip Generator, so AI output stays
 * editable across visits. Stored on the agent node as data.clipEdits[promptKey].
 *
 * Body: { workflowId, nodeId, promptKey: "prompt_<n>", prompt?: string | null, aspectRatio?: "9:16" | "16:9" | "1:1" }
 * - prompt: string saves the edited prompt; null removes it (back to the AI prompt)
 * - aspectRatio: saves the clip's aspect ratio
 * Returns: { clipEdits } — the node's full clipEdits map after the change
 */

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';

const ASPECT_RATIOS = ['9:16', '16:9', '1:1'];
const MAX_PROMPT_LENGTH = 4000;

type ClipEdit = { prompt?: string; aspectRatio?: string; updatedAt?: string };
type WorkflowNode = { id: string; data?: { clipEdits?: Record<string, ClipEdit> } };

export async function PATCH(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { workflowId, nodeId, promptKey, prompt, aspectRatio } = await request.json();

    if (typeof workflowId !== 'string' || typeof nodeId !== 'string' || !/^prompt_\d{1,3}$/.test(promptKey)) {
      return NextResponse.json({ error: 'workflowId, nodeId and a promptKey like "prompt_0" are required' }, { status: 400 });
    }
    if (prompt !== undefined && prompt !== null && (typeof prompt !== 'string' || prompt.length > MAX_PROMPT_LENGTH)) {
      return NextResponse.json({ error: `prompt must be a string of at most ${MAX_PROMPT_LENGTH} characters, or null` }, { status: 400 });
    }
    if (aspectRatio !== undefined && !ASPECT_RATIOS.includes(aspectRatio)) {
      return NextResponse.json({ error: `aspectRatio must be one of ${ASPECT_RATIOS.join(', ')}` }, { status: 400 });
    }

    await connectDB();
    const workflow = await ScriptWorkflow.findOne({ _id: workflowId, userId })
      .select('nodes')
      .lean<{ nodes: WorkflowNode[] }>();
    const node = workflow?.nodes?.find((n) => n.id === nodeId);
    if (!node) {
      return NextResponse.json({ error: 'Workflow or node not found' }, { status: 404 });
    }

    // Merge the change into this clip's saved edit
    const edit: ClipEdit = { ...(node.data?.clipEdits?.[promptKey] || {}) };
    if (prompt === null) delete edit.prompt;
    else if (typeof prompt === 'string') edit.prompt = prompt;
    if (aspectRatio) edit.aspectRatio = aspectRatio;

    const path = `nodes.$.data.clipEdits.${promptKey}`;
    const hasEdit = edit.prompt !== undefined || edit.aspectRatio !== undefined;
    await ScriptWorkflow.updateOne(
      { _id: workflowId, userId, 'nodes.id': nodeId },
      hasEdit
        ? { $set: { [path]: { ...edit, updatedAt: new Date().toISOString() } } }
        : { $unset: { [path]: 1 } }
    );

    const clipEdits = { ...(node.data?.clipEdits || {}) };
    if (hasEdit) clipEdits[promptKey] = edit;
    else delete clipEdits[promptKey];

    return NextResponse.json({ success: true, clipEdits });
  } catch (error) {
    console.error('Clip edit save error:', error);
    return NextResponse.json({ error: 'Failed to save clip edit' }, { status: 500 });
  }
}
