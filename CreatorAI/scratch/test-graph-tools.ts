// Verifies the Graph Editor tool loop against Gemini with an in-memory GraphStore,
// and compares token use with a full graph re-extraction of the same script.
// Run from CreatorAI/: node scratch/test-graph-tools.ts
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText, generateObject, stepCountIs } from 'ai';
import { z } from 'zod';
import {
  GRAPH_EDITOR_SYSTEM_PROMPT,
  buildGraphEditPrompt,
  buildScriptChangeInstruction,
  changeKeywords,
  createGraphTools,
  diffScript,
  type GraphNodeDetail,
  type GraphNodeType,
  type GraphOperation,
  type GraphStore,
  type NodeProperties,
} from '../lib/agents/graph-tools.ts';

process.loadEnvFile('.env.local');
const google = createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GEMINI_API_KEY });
const model = google(process.env.TEST_MODEL || process.env.GEMINI_FLASH_MODEL || "gemini-3.6-flash");

type MemNode = { id: string; type: GraphNodeType; props: NodeProperties };
type MemLink = { source: string; target: string; relation: string };

class MemoryStore implements GraphStore {
  nodes = new Map<string, MemNode>();
  links: MemLink[] = [];
  async search(query: string, types?: GraphNodeType[]) {
    const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    return [...this.nodes.values()]
      .filter((n) => !types?.length || types.includes(n.type))
      .filter((n) => !words.length || words.some((w) => `${n.props.name} ${n.props.description ?? ''}`.toLowerCase().includes(w)))
      .map((n) => ({ id: n.id, type: n.type, name: n.props.name ?? n.id, description: n.props.description }));
  }
  async getNode(id: string): Promise<GraphNodeDetail | null> {
    const n = this.nodes.get(id);
    if (!n) return null;
    const links = this.links.filter((l) => l.source === id || l.target === id).map((l) => {
      const other = l.source === id ? l.target : l.source;
      return { direction: (l.source === id ? 'out' : 'in') as 'out' | 'in', relation: l.relation, nodeId: other, nodeName: this.nodes.get(other)?.props.name ?? other };
    });
    return { id, type: n.type, name: n.props.name ?? id, description: n.props.description, properties: { ...n.props }, links };
  }
  async upsertNode(type: GraphNodeType, id: string, props: NodeProperties) {
    const existing = this.nodes.get(id);
    this.nodes.set(id, { id, type, props: { ...existing?.props, ...props } });
    return { id, created: !existing };
  }
  async updateNode(id: string, props: NodeProperties) {
    const n = this.nodes.get(id);
    if (!n) return false;
    n.props = { ...n.props, ...props };
    return true;
  }
  async deleteNode(id: string) {
    this.links = this.links.filter((l) => l.source !== id && l.target !== id);
    return this.nodes.delete(id);
  }
  async link(source: string, target: string, relation: string) {
    if (!this.nodes.has(source) || !this.nodes.has(target)) return false;
    if (!this.links.some((l) => l.source === source && l.target === target && l.relation === relation)) {
      this.links.push({ source, target, relation });
    }
    return true;
  }
  async unlink(source: string, target: string, relation?: string) {
    const before = this.links.length;
    this.links = this.links.filter((l) => !(((l.source === source && l.target === target) || (l.source === target && l.target === source)) && (!relation || l.relation === relation)));
    return before - this.links.length;
  }
  async countNodes() { return this.nodes.size; }
}

const before = `[00:00] HOOK: I saved $10,000 in 6 months on a normal salary.
[00:08] Hi, I'm Maya and this is Money Mondays.
[00:15] Step 1: track every expense with the Notion budget template.
[00:45] Step 2: automate savings on payday.
[01:20] This video is sponsored by Wise.
[01:30] CTA: subscribe for next week's investing video.`;

const after = `[00:00] HOOK: I saved $10,000 in 6 months on a normal salary.
[00:08] Hi, I'm Maya and this is Money Mondays.
[00:15] Step 1: track every expense with the Notion budget template.
[00:45] Step 2: automate savings on payday.
[01:05] Step 3: my friend Arjun shows his no-spend weekend challenge, filmed at the farmers market.
[01:30] CTA: subscribe for next week's investing video.`;

const store = new MemoryStore();
const seed: Array<[GraphNodeType, string, NodeProperties]> = [
  ['person', 'person-maya', { name: 'Maya', role: 'host' }],
  ['person', 'person-wise', { name: 'Wise', role: 'sponsor' }],
  ['location', 'loc-home-studio', { name: 'Home studio' }],
  ['asset', 'asset-notion-template', { name: 'Notion budget template', subtype: 'product' }],
  ['segment', 'seg-hook', { name: 'Hook', timestamp: '00:00-00:08' }],
  ['segment', 'seg-step-1', { name: 'Step 1: track expenses', timestamp: '00:15-00:45' }],
  ['segment', 'seg-step-2', { name: 'Step 2: automate savings', timestamp: '00:45-01:20' }],
  ['segment', 'seg-sponsor', { name: 'Wise sponsor read', timestamp: '01:20-01:30' }],
  ['segment', 'seg-cta', { name: 'CTA', timestamp: '01:30-' }],
  ['pillar', 'pillar-money-mondays', { name: 'Money Mondays' }],
];
for (const [type, id, props] of seed) await store.upsertNode(type, id, props);
await store.link('person-wise', 'seg-sponsor', 'sponsors');
await store.link('asset-notion-template', 'seg-step-1', 'used-in');

// 1) Incremental: only the diff goes to the model
const operations: GraphOperation[] = [];
const diff = diffScript(before, after);
const t0 = Date.now();
const incremental = await generateText({
  maxRetries: 0,
  model,
  system: GRAPH_EDITOR_SYSTEM_PROMPT,
  prompt: buildGraphEditPrompt(
    buildScriptChangeInstruction(diff),
    await store.search(changeKeywords(buildScriptChangeInstruction(diff)).join(' '), undefined, 30),
  ),
  tools: createGraphTools(store, 'wf-test-123456', operations),
  stopWhen: stepCountIs(15),
  temperature: 0.2,
});
console.log(`INCREMENTAL ${Date.now() - t0}ms steps=${incremental.steps.length} tokens in=${incremental.totalUsage.inputTokens} out=${incremental.totalUsage.outputTokens}`);
for (const op of operations) console.log(`  ${op.ok ? 'ok ' : 'ERR'} ${op.tool} ${JSON.stringify(op.input)}`);
console.log(`  summary: ${incremental.text.trim()}`);
console.log(`  nodes now: ${[...store.nodes.values()].map((n) => n.props.name).join(', ')}`);
console.log(`  links now: ${store.links.map((l) => `${l.source} -${l.relation}-> ${l.target}`).join('; ')}`);

// 2) Baseline: full re-extraction of the whole script (old behaviour)
const t1 = Date.now();
const full = await generateObject({
  maxRetries: 0,
  model,
  schema: z.object({
    nodes: z.array(z.object({ id: z.string(), type: z.string(), name: z.string(), description: z.string(), timestamp: z.string() })),
    links: z.array(z.object({ source: z.string(), target: z.string(), relation: z.string() })),
  }),
  prompt: `Extract the complete asset graph (people, locations, assets, segments, pillars and their links) from this script:\n${after}`,
  temperature: 0.2,
});
console.log(`FULL REBUILD ${Date.now() - t1}ms tokens in=${full.usage.inputTokens} out=${full.usage.outputTokens}`);
