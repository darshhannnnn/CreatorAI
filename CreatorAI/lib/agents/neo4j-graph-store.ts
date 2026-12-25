/**
 * Neo4j implementation of GraphStore, scoped to one workflow.
 *
 * Labels and structural relationship types come only from fixed maps, never from model
 * output, so tool input cannot inject Cypher. Model-chosen relations are stored as the
 * `type` property of a RELATES_TO relationship, matching the original graph format.
 */

import neo4j from 'neo4j-driver';
import { runQuery } from '@/lib/neo4j';
import {
  NODE_TYPE_LABELS,
  nodeTypeForLabel,
  type GraphLabel,
  type GraphNodeDetail,
  type GraphNodeSummary,
  type GraphNodeType,
  type GraphStore,
  type NodeProperties,
} from './graph-tools';

const LABELS = Object.values(NODE_TYPE_LABELS);

// Structural link from each node to the workflow's Chapter node, as created by the full extraction.
const CHAPTER_RELATION: Record<GraphLabel, string> = {
  Character: 'APPEARS_IN',
  Location: 'FEATURED_IN',
  Object: 'APPEARS_IN',
  Event: 'OCCURS_IN',
  PlotThread: 'ADVANCES_IN',
};

const toNumber = (value: unknown): number =>
  neo4j.isInt(value) ? (value as ReturnType<typeof neo4j.int>).toNumber() : Number(value ?? 0);

const IN_WORKFLOW = (v: string) => `(${v}.workflowId = $workflowId AND ${v}.id STARTS WITH $workflowId + '::')`;

/** Map tool properties to stored node properties (`subtype` is stored as `type`, as in the full extraction). */
function toStoredProperties(properties: NodeProperties): Record<string, string> {
  const { subtype, ...rest } = properties;
  return { ...rest, ...(subtype ? { type: subtype } : {}) } as Record<string, string>;
}

function summarize(id: string, labels: string[], name: string | null, description: string | null): GraphNodeSummary | null {
  const type = labels.map(nodeTypeForLabel).find(Boolean);
  if (!type) return null;
  return { id, type, name: name || id, ...(description ? { description } : {}) };
}

export class Neo4jGraphStore implements GraphStore {
  constructor(private readonly workflowId: string) {}

  private scoped(id: string): string {
    return id.startsWith(`${this.workflowId}::`) ? id : `${this.workflowId}::${id}`;
  }

  async search(query: string, types: GraphNodeType[] | undefined, limit: number): Promise<GraphNodeSummary[]> {
    const labels = types?.length ? types.map((t) => NODE_TYPE_LABELS[t]) : LABELS;
    const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    const rows = await runQuery(`
      MATCH (n)
      WHERE any(l IN labels(n) WHERE l IN $labels) AND ${IN_WORKFLOW('n')}
        AND (size($words) = 0 OR any(w IN $words WHERE
              toLower(coalesce(n.name, '')) CONTAINS w OR toLower(coalesce(n.description, '')) CONTAINS w))
      RETURN n.id AS id, labels(n) AS labels, n.name AS name, n.description AS description
      LIMIT $limit
    `, { labels, words, limit: neo4j.int(limit), workflowId: this.workflowId });
    return rows.map((r) => summarize(r.id, r.labels, r.name, r.description)).filter(Boolean) as GraphNodeSummary[];
  }

  async getNode(id: string): Promise<GraphNodeDetail | null> {
    const rows = await runQuery(`
      MATCH (n { id: $id }) WHERE ${IN_WORKFLOW('n')}
      OPTIONAL MATCH (n)-[r]-(m) WHERE m.name IS NOT NULL AND ${IN_WORKFLOW('m')}
      RETURN n, labels(n) AS labels,
             collect(CASE WHEN m IS NULL THEN NULL ELSE {
               direction: CASE WHEN startNode(r) = n THEN 'out' ELSE 'in' END,
               relation: coalesce(r.type, type(r)), nodeId: m.id, nodeName: m.name } END) AS links
    `, { id: this.scoped(id), workflowId: this.workflowId });
    if (!rows.length) return null;
    const { n, labels, links } = rows[0];
    const summary = summarize(n.properties.id, labels, n.properties.name, n.properties.description);
    if (!summary) return null;
    const { workflowIds: _ids, workflowId: _wf, ...properties } = n.properties;
    return { ...summary, properties, links: links.filter(Boolean).slice(0, 40) };
  }

  async upsertNode(type: GraphNodeType, id: string, properties: NodeProperties) {
    const label = NODE_TYPE_LABELS[type];
    const rows = await runQuery(`
      MERGE (n:${label} { id: $id })
      ON CREATE SET n._created = true
      SET n += $props,
          n.workflowId = $workflowId,
          n.lastUpdated = datetime()
      WITH n, coalesce(n._created, false) AS created
      REMOVE n._created
      WITH n, created
      OPTIONAL MATCH (ch:Chapter) WHERE ${IN_WORKFLOW('ch')}
      WITH n, created, head(collect(ch)) AS ch
      FOREACH (_ IN CASE WHEN ch IS NULL THEN [] ELSE [1] END | MERGE (n)-[:${CHAPTER_RELATION[label]}]->(ch))
      RETURN created
    `, { id: this.scoped(id), props: toStoredProperties(properties), workflowId: this.workflowId });
    return { id: this.scoped(id), created: !!rows[0]?.created };
  }

  async updateNode(id: string, properties: NodeProperties): Promise<boolean> {
    const rows = await runQuery(`
      MATCH (n { id: $id }) WHERE ${IN_WORKFLOW('n')}
      SET n += $props, n.lastUpdated = datetime()
      RETURN n.id AS id
    `, { id: this.scoped(id), props: toStoredProperties(properties), workflowId: this.workflowId });
    return rows.length > 0;
  }

  async deleteNode(id: string): Promise<boolean> {
    const rows = await runQuery(`
      MATCH (n { id: $id }) WHERE ${IN_WORKFLOW('n')}
      DETACH DELETE n
      RETURN count(n) AS removed
    `, { id: this.scoped(id), workflowId: this.workflowId });
    return toNumber(rows[0]?.removed) > 0;
  }

  async link(sourceId: string, targetId: string, relation: string, description?: string): Promise<boolean> {
    const rows = await runQuery(`
      MATCH (a { id: $sourceId }) WHERE ${IN_WORKFLOW('a')}
      MATCH (b { id: $targetId }) WHERE ${IN_WORKFLOW('b')}
      MERGE (a)-[r:RELATES_TO { type: $relation }]->(b)
      SET r.description = coalesce($description, r.description, ''), r.lastUpdated = datetime()
      RETURN count(r) AS linked
    `, { sourceId: this.scoped(sourceId), targetId: this.scoped(targetId), relation, description: description ?? null, workflowId: this.workflowId });
    return toNumber(rows[0]?.linked) > 0;
  }

  async unlink(sourceId: string, targetId: string, relation?: string): Promise<number> {
    const rows = await runQuery(`
      MATCH (a { id: $sourceId })-[r:RELATES_TO]-(b { id: $targetId })
      WHERE ${IN_WORKFLOW('a')} AND ${IN_WORKFLOW('b')} AND ($relation IS NULL OR r.type = $relation)
      DELETE r
      RETURN count(r) AS removed
    `, { sourceId: this.scoped(sourceId), targetId: this.scoped(targetId), relation: relation ?? null, workflowId: this.workflowId });
    return toNumber(rows[0]?.removed);
  }

  async countNodes(): Promise<number> {
    const rows = await runQuery(`
      MATCH (n) WHERE any(l IN labels(n) WHERE l IN $labels) AND ${IN_WORKFLOW('n')}
      RETURN count(n) AS total
    `, { labels: LABELS, workflowId: this.workflowId });
    return toNumber(rows[0]?.total);
  }
}
