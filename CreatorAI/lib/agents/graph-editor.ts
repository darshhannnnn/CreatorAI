/**
 * Graph Editor agent: applies incremental changes to a workflow's asset graph with tools.
 *
 * Used for script edits (only the diff is sent) and for natural-language graph edits.
 * A full extraction (analyzeManuscript + updateGraph) is only needed to build a graph the first time.
 */

import { safeGenerateWithTools } from '@/lib/ai-provider';
import { isNeo4jAvailable } from '@/lib/neo4j';
import { createLogger } from '@/lib/logger';
import {
  GRAPH_EDITOR_SYSTEM_PROMPT,
  buildGraphEditPrompt,
  buildScriptChangeInstruction,
  changeKeywords,
  createGraphTools,
  diffScript,
  type GraphOperation,
  type GraphStore,
} from './graph-tools';
import { Neo4jGraphStore } from './neo4j-graph-store';

const log = createLogger('graph-editor');

// Above this share of changed lines, one full extraction is cheaper than many tool calls.
const MAX_INCREMENTAL_CHANGE_RATIO = 0.6;

export interface GraphEditResult {
  success: boolean;
  mode: 'incremental' | 'unchanged' | 'needs-full-build' | 'unavailable';
  summary: string;
  operations: GraphOperation[];
  error?: string;
}

export async function editGraphWithTools(params: {
  workflowId: string;
  instruction: string;
  apiKey?: string | null;
  store?: GraphStore;
}): Promise<GraphEditResult> {
  if (!params.store && !(await isNeo4jAvailable())) {
    return { success: false, mode: 'unavailable', summary: 'Neo4j is unavailable.', operations: [] };
  }

  const store = params.store ?? new Neo4jGraphStore(params.workflowId);
  const operations: GraphOperation[] = [];
  const tools = createGraphTools(store, params.workflowId, operations);

  // Prefetch the nodes the change most likely touches, so the model needs fewer search steps.
  const relevantNodes = await store.search(changeKeywords(params.instruction).join(' '), undefined, 30);

  const { text, steps, success, error } = await safeGenerateWithTools(
    { system: GRAPH_EDITOR_SYSTEM_PROMPT, prompt: buildGraphEditPrompt(params.instruction, relevantNodes), tools, maxSteps: 15 },
    { model: 'flash', apiKey: params.apiKey ?? undefined }
  );

  log.info('Graph edit finished', {
    workflowId: params.workflowId,
    success,
    steps,
    writes: operations.filter((op) => !['search_graph', 'get_node'].includes(op.tool)).length,
  });

  return { success, mode: 'incremental', summary: text || error || '', operations, error };
}

/**
 * Sync the graph after a script edit. Sends only the changed lines to the Graph Editor.
 * Returns mode 'needs-full-build' when the graph is empty or the change is too large.
 */
export async function syncGraphWithScriptChange(params: {
  workflowId: string;
  previousText: string;
  nextText: string;
  apiKey?: string | null;
  store?: GraphStore;
}): Promise<GraphEditResult> {
  if (!params.store && !(await isNeo4jAvailable())) {
    return { success: false, mode: 'unavailable', summary: 'Neo4j is unavailable.', operations: [] };
  }

  const store = params.store ?? new Neo4jGraphStore(params.workflowId);
  const diff = diffScript(params.previousText, params.nextText);
  const changed = diff.added.length + diff.removed.length;

  if (changed === 0) {
    return { success: true, mode: 'unchanged', summary: 'No content change.', operations: [] };
  }

  const totalLines = Math.max(1, params.nextText.split(/\r?\n/).filter((line) => line.trim()).length);
  if ((await store.countNodes()) === 0 || changed / totalLines > MAX_INCREMENTAL_CHANGE_RATIO) {
    return { success: true, mode: 'needs-full-build', summary: 'Full extraction required.', operations: [] };
  }

  return editGraphWithTools({
    workflowId: params.workflowId,
    instruction: buildScriptChangeInstruction(diff),
    apiKey: params.apiKey,
    store,
  });
}
