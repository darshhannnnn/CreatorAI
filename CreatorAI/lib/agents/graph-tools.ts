/**
 * Graph tools for incremental asset-graph edits.
 *
 * Instead of re-extracting the whole graph on every change, the Graph Editor agent receives
 * only the change (a script diff or an instruction) and edits the graph with these tools.
 * Token cost scales with the size of the change, not the size of the graph.
 *
 * This module has no database dependency: tools run against a GraphStore, so the same tools
 * work with Neo4j (neo4j-graph-store.ts) or any other store.
 */

import { tool } from 'ai';
import { z } from 'zod';

// Creator-facing node types mapped to the Neo4j labels used by the graph and visualizations.
export const NODE_TYPE_LABELS = {
  person: 'Character',
  location: 'Location',
  asset: 'Object',
  segment: 'Event',
  pillar: 'PlotThread',
} as const;

export type GraphNodeType = keyof typeof NODE_TYPE_LABELS;
export type GraphLabel = (typeof NODE_TYPE_LABELS)[GraphNodeType];

export const NODE_TYPES = Object.keys(NODE_TYPE_LABELS) as [GraphNodeType, ...GraphNodeType[]];

export function nodeTypeForLabel(label: string): GraphNodeType | undefined {
  return (Object.keys(NODE_TYPE_LABELS) as GraphNodeType[]).find((t) => NODE_TYPE_LABELS[t] === label);
}

export interface GraphNodeSummary {
  id: string;
  type: GraphNodeType;
  name: string;
  description?: string;
}

export interface GraphNodeDetail extends GraphNodeSummary {
  properties: Record<string, unknown>;
  links: Array<{ direction: 'out' | 'in'; relation: string; nodeId: string; nodeName: string }>;
}

/** Editable node properties. Kept small so the model cannot write arbitrary data. */
export const NodePropertiesSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional().describe('Short description'),
  role: z.string().optional().describe('person: host | guest | sponsor | brand | audience-persona | mentioned'),
  subtype: z.string().optional().describe('asset: video | b-roll | image | audio | graphic | product | prop; location: studio | outdoor | ...'),
  timestamp: z.string().optional().describe('segment: footage time range such as "00:01:10-00:01:45"'),
  status: z.string().optional().describe('pillar: active | resolved | dormant | foreshadowed; person: active | one-off | recurring'),
  significance: z.string().optional().describe('Why it matters or where it is used'),
});

export type NodeProperties = z.infer<typeof NodePropertiesSchema>;

export interface GraphStore {
  search(query: string, types: GraphNodeType[] | undefined, limit: number): Promise<GraphNodeSummary[]>;
  getNode(id: string): Promise<GraphNodeDetail | null>;
  /** Creates the node, or updates it when the id already exists. Returns the node id. */
  upsertNode(type: GraphNodeType, id: string, properties: NodeProperties): Promise<{ id: string; created: boolean }>;
  updateNode(id: string, properties: NodeProperties): Promise<boolean>;
  deleteNode(id: string): Promise<boolean>;
  link(sourceId: string, targetId: string, relation: string, description?: string): Promise<boolean>;
  unlink(sourceId: string, targetId: string, relation?: string): Promise<number>;
  countNodes(): Promise<number>;
}

export interface GraphOperation {
  tool: string;
  input: unknown;
  ok: boolean;
  detail?: string;
}

const ID_PREFIXES: Record<GraphNodeType, string> = {
  person: 'person',
  location: 'loc',
  asset: 'asset',
  segment: 'seg',
  pillar: 'pillar',
};

export function makeNodeId(type: GraphNodeType, name: string, scope: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'node';
  return `${ID_PREFIXES[type]}-${slug}-${scope.slice(-6)}`;
}

function cleanProperties(properties: NodeProperties): NodeProperties {
  return Object.fromEntries(
    Object.entries(properties).filter(([, value]) => typeof value === 'string' && value.trim() !== '')
  ) as NodeProperties;
}

/**
 * Build the tool set for one workflow's graph. Every call is recorded in `operations`.
 */
export function createGraphTools(store: GraphStore, scope: string, operations: GraphOperation[] = []) {
  const record = <T>(name: string, input: unknown, ok: boolean, result: T, detail?: string): T => {
    operations.push({ tool: name, input, ok, detail });
    return result;
  };

  return {
    search_graph: tool({
      description: 'Find existing nodes by name or description. Always search before creating a node to avoid duplicates.',
      inputSchema: z.object({
        query: z.string().describe('Words to match against node names and descriptions. Empty string lists nodes.'),
        types: z.array(z.enum(NODE_TYPES)).optional().describe('Limit to these node types'),
      }),
      execute: async ({ query, types }) => {
        const nodes = await store.search(query, types, 25);
        return record('search_graph', { query, types }, true, { nodes });
      },
    }),

    get_node: tool({
      description: 'Get one node with all properties and its links.',
      inputSchema: z.object({ id: z.string() }),
      execute: async ({ id }) => {
        const node = await store.getNode(id);
        return record('get_node', { id }, !!node, node ? { node } : { error: `Node ${id} not found` });
      },
    }),

    upsert_node: tool({
      description: 'Create a node, or update it if the id already exists. Omit id to create a new node.',
      inputSchema: z.object({
        type: z.enum(NODE_TYPES),
        id: z.string().optional().describe('Existing node id to update. Omit for a new node.'),
        properties: NodePropertiesSchema.extend({ name: z.string() }),
      }),
      execute: async ({ type, id, properties }) => {
        const nodeId = id || makeNodeId(type, properties.name, scope);
        const result = await store.upsertNode(type, nodeId, cleanProperties(properties));
        return record('upsert_node', { type, id: nodeId, properties }, true, result,
          result.created ? 'created' : 'updated');
      },
    }),

    update_node: tool({
      description: 'Change some properties of an existing node. Only the given properties change.',
      inputSchema: z.object({ id: z.string(), properties: NodePropertiesSchema }),
      execute: async ({ id, properties }) => {
        const ok = await store.updateNode(id, cleanProperties(properties));
        return record('update_node', { id, properties }, ok, ok ? { ok } : { error: `Node ${id} not found` });
      },
    }),

    delete_node: tool({
      description: 'Remove a node and its links. Use only when the content no longer contains it.',
      inputSchema: z.object({ id: z.string() }),
      execute: async ({ id }) => {
        const ok = await store.deleteNode(id);
        return record('delete_node', { id }, ok, ok ? { ok } : { error: `Node ${id} not found` });
      },
    }),

    link_nodes: tool({
      description: 'Create or update a link between two nodes, e.g. person "appears-in" segment, asset "used-in" segment, brand "sponsors" segment.',
      inputSchema: z.object({
        sourceId: z.string(),
        targetId: z.string(),
        relation: z.string().describe('Short verb phrase such as appears-in, used-in, sponsors, features, part-of'),
        description: z.string().optional(),
      }),
      execute: async ({ sourceId, targetId, relation, description }) => {
        const ok = await store.link(sourceId, targetId, relation, description);
        return record('link_nodes', { sourceId, targetId, relation }, ok,
          ok ? { ok } : { error: 'Source or target node not found' });
      },
    }),

    unlink_nodes: tool({
      description: 'Remove links between two nodes. Omit relation to remove all links between them.',
      inputSchema: z.object({ sourceId: z.string(), targetId: z.string(), relation: z.string().optional() }),
      execute: async ({ sourceId, targetId, relation }) => {
        const removed = await store.unlink(sourceId, targetId, relation);
        return record('unlink_nodes', { sourceId, targetId, relation }, removed > 0, { removed });
      },
    }),
  };
}

export const GRAPH_EDITOR_SYSTEM_PROMPT = `You are the Graph Editor of CreatorAI. You keep a creator's asset graph in sync with their content.

The graph has these node types:
- person: the creator, guests, sponsors, brands
- location: shoot locations and setups
- asset: footage, B-roll, images, audio, graphics, products, props
- segment: content beats (hook, intro, key point, demo, story, CTA, outro), with footage timestamps when known
- pillar: content pillars, topic threads and recurring series

RULES:
- Edit incrementally. Change only what the given change requires. Never rebuild or re-create unchanged nodes.
- RELEVANT EXISTING NODES are given with each request. Use them directly; call search_graph only for
  things that are not listed, so you reuse existing nodes instead of making duplicates.
- Make independent tool calls in the same step (for example, create several nodes at once).
- Use get_node before deleting or relinking when you are not sure of a node's links.
- Delete a node only when the content clearly no longer contains it.
- Keep names short and descriptions under 25 words.
- When you are done, reply with one short sentence that summarizes the edits. If no edit is needed, say so and call no write tools.`;

/** Line-level diff of two script versions. Returns only removed and added lines. */
export function diffScript(previousText: string, nextText: string): { removed: string[]; added: string[] } {
  const normalize = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const before = normalize(previousText);
  const after = normalize(nextText);

  const remaining = new Map<string, number>();
  for (const line of after) remaining.set(line, (remaining.get(line) || 0) + 1);

  const removed: string[] = [];
  for (const line of before) {
    const count = remaining.get(line) || 0;
    if (count > 0) remaining.set(line, count - 1);
    else removed.push(line);
  }

  const used = new Map<string, number>();
  for (const line of before) used.set(line, (used.get(line) || 0) + 1);
  const added: string[] = [];
  for (const line of after) {
    const count = used.get(line) || 0;
    if (count > 0) used.set(line, count - 1);
    else added.push(line);
  }

  return { removed, added };
}

export function buildScriptChangeInstruction(diff: { removed: string[]; added: string[] }): string {
  const section = (title: string, lines: string[]) =>
    lines.length ? `${title}:\n${lines.map((line) => `- ${line}`).join('\n')}` : `${title}: none`;
  return `The creator edited their script. Update the graph to match ONLY these changes.

${section('REMOVED LINES', diff.removed)}

${section('ADDED LINES', diff.added)}`;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'this', 'that', 'from', 'your', 'you', 'are', 'was', 'his', 'her', 'its', 'our',
  'step', 'none', 'lines', 'removed', 'added',
  // Words of the script-change instruction header
  'creator', 'edited', 'their', 'script', 'update', 'graph', 'match', 'only', 'these', 'changes',
]);

/** Keywords used to prefetch the nodes a change is likely to touch. */
export function changeKeywords(text: string, max = 40): string[] {
  const words = text.toLowerCase().replace(/\[[^\]]*\]/g, ' ').split(/[^a-z0-9$]+/);
  return [...new Set(words.filter((w) => w.length > 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w)))].slice(0, max);
}

/** Final prompt for the Graph Editor: the change plus the nodes it most likely touches. */
export function buildGraphEditPrompt(instruction: string, relevantNodes: GraphNodeSummary[]): string {
  const nodes = relevantNodes.length
    ? relevantNodes.map((n) => `- ${n.id} [${n.type}] ${n.name}${n.description ? ` - ${n.description}` : ''}`).join('\n')
    : '- none found';
  return `${instruction}

RELEVANT EXISTING NODES:
${nodes}`;
}
