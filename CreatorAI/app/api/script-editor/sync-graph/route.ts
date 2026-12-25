import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';
import { analyzeManuscript } from '@/lib/agents/story-intelligence-core';
import { updateGraph, initializeGraphSchema } from '@/lib/agents/story-knowledge-graph';
import { syncGraphWithScriptChange } from '@/lib/agents/graph-editor';
import { getUserGeminiKey } from '@/lib/api-key-utils';
import { isNeo4jAvailable } from '@/lib/neo4j';

/**
 * POST /api/script-editor/sync-graph
 *
 * Keeps the asset graph in sync with the script editor.
 * - The workflow stores the script text of the last sync (graphSyncedText). When it exists and the
 *   graph is not empty, only the changed lines go to the Graph Editor agent, which edits the graph
 *   with tools (incremental, cost scales with the change).
 * - First sync, empty graph or a very large rewrite: one full extraction rebuilds the graph.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { text, workflowId, chapterNumber = 1 } = await request.json();

    if (!text || !workflowId) {
      return NextResponse.json(
        { error: 'Text and workflowId are required' },
        { status: 400 }
      );
    }

    await connectDB();
    const workflow = await ScriptWorkflow.findOne({ _id: workflowId, userId: (session.user as { id?: string }).id })
      .select('+graphSyncedText')
      .lean<{ graphSyncedText?: string }>();
    if (!workflow) {
      return NextResponse.json({ error: 'Workflow not found' }, { status: 404 });
    }

    // Check first, so no tokens are spent on a graph that cannot be stored
    if (!(await isNeo4jAvailable())) {
      return NextResponse.json({ error: 'Neo4j is unavailable. Graph sync skipped.' }, { status: 503 });
    }

    const apiKey = await getUserGeminiKey(session);
    await initializeGraphSchema();

    const markSynced = () => ScriptWorkflow.updateOne({ _id: workflowId }, { $set: { graphSyncedText: text } });

    if (typeof workflow.graphSyncedText === 'string') {
      const incremental = await syncGraphWithScriptChange({
        workflowId,
        previousText: workflow.graphSyncedText,
        nextText: text,
        apiKey,
      });

      if (incremental.mode === 'unavailable') {
        return NextResponse.json({ error: incremental.summary }, { status: 503 });
      }
      if (incremental.mode !== 'needs-full-build') {
        if (incremental.success && incremental.mode === 'incremental') await markSynced();
        return NextResponse.json(
          {
            success: incremental.success,
            mode: incremental.mode,
            message: incremental.summary,
            operations: incremental.operations.length,
          },
          { status: incremental.success ? 200 : 500 }
        );
      }
    }

    // Full extraction: builds the graph from the whole script.
    const analysis = await analyzeManuscript(text, chapterNumber, undefined, undefined, apiKey);
    analysis.workflowId = workflowId;
    const result = await updateGraph(analysis, true);

    if (!result.success) {
      return NextResponse.json({ error: result.message }, { status: 500 });
    }
    await markSynced();

    return NextResponse.json({
      success: true,
      mode: 'full-build',
      message: 'Asset graph rebuilt',
      analysisSummary: {
        people: analysis.characters.length,
        locations: analysis.locations.length,
        segments: analysis.events.length
      }
    });
  } catch (error) {
    console.error('Graph sync error:', error);
    return NextResponse.json(
      { error: 'Failed to synchronize graph' },
      { status: 500 }
    );
  }
}
