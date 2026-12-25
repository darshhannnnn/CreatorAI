import { AGENT_DEFINITIONS } from '@/lib/agents/definitions';
import type { AgentType, CreatorAIEdge, CreatorAINode, WorkflowInput } from '@/types/workflow';

/** The original CreatorAI end-to-end workflow. These agents are never optional. */
export const CORE_AGENT_TYPES = [
  'story-intelligence',
  'knowledge-graph',
  'temporal-reasoning',
  'continuity-validator',
  'creative-coauthor',
  'intelligent-recall',
  'cinematic-teaser',
] as const satisfies readonly AgentType[];

const STANDARD_CONNECTIONS = [
  { from: 'story-intelligence', to: 'knowledge-graph', semantic: 'content context and entities', description: 'Ground the asset graph in the creator brief and source material.' },
  { from: 'knowledge-graph', to: 'temporal-reasoning', semantic: 'asset graph and transcript context', description: 'Align script beats against the available footage and indexed assets.' },
  { from: 'temporal-reasoning', to: 'continuity-validator', semantic: 'timeline alignment and issues', description: 'Validate the aligned story, coverage, and publish risks.' },
  { from: 'continuity-validator', to: 'creative-coauthor', semantic: 'quality guidance and constraints', description: 'Use validated context when creating hooks and adaptations.' },
  { from: 'creative-coauthor', to: 'intelligent-recall', semantic: 'creative directions and content angles', description: 'Make the current creative direction queryable across the content library.' },
  { from: 'intelligent-recall', to: 'cinematic-teaser', semantic: 'relevant assets and performance context', description: 'Use recalled assets and patterns to plan short-form clips.' },
] as const satisfies ReadonlyArray<{ from: AgentType; to: AgentType; semantic: string; description: string }>;

const THUMBNAIL_CONNECTIONS = [
  { from: 'creative-coauthor', to: 'thumbnail-designer', semantic: 'hook and title directions', description: 'Turn the selected hook and creative direction into cover-art concepts.' },
  { from: 'cinematic-teaser', to: 'thumbnail-designer', semantic: 'clip highlights and visual direction', description: 'Match thumbnail concepts to the generated short-form clips.' },
] as const satisfies ReadonlyArray<{ from: AgentType; to: AgentType; semantic: string; description: string }>;

type BlueprintAgent = {
  agentId?: string;
  position?: { x?: unknown; y?: unknown };
};

type BlueprintConnection = {
  from?: string;
  to?: string;
  semantic?: unknown;
  description?: unknown;
};

type EnsureCoreWorkflowOptions = {
  brief?: string;
  inputs?: WorkflowInput[] | unknown;
  agents?: BlueprintAgent[] | unknown;
  connections?: BlueprintConnection[] | unknown;
  existingNodes?: CreatorAINode[] | unknown;
  existingEdges?: CreatorAIEdge[] | unknown;
};

const isAgentType = (value: unknown): value is AgentType =>
  typeof value === 'string' && value in AGENT_DEFINITIONS;

const validPosition = (value: unknown) => {
  const position = value as { x?: unknown; y?: unknown } | undefined;
  if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.y)) return null;
  return { x: Number(position.x), y: Number(position.y) };
};

// A stable production map is easier to scan than a single horizontal chain.
// The canvas preserves any positions a creator has moved and saved; these only
// place new or repaired cards.
const CORE_WORKFLOW_LAYOUT: Partial<Record<AgentType, { x: number; y: number }>> = {
  'story-intelligence': { x: 80, y: 420 },
  'knowledge-graph': { x: 430, y: 80 },
  'temporal-reasoning': { x: 780, y: 80 },
  'continuity-validator': { x: 1130, y: 80 },
  'creative-coauthor': { x: 1130, y: 760 },
  'intelligent-recall': { x: 780, y: 760 },
  'cinematic-teaser': { x: 430, y: 760 },
  'thumbnail-designer': { x: 1480, y: 760 },
};

const defaultPosition = (type: AgentType, index: number) =>
  CORE_WORKFLOW_LAYOUT[type] || {
    x: 80 + (index % 3) * 360,
    y: 80 + Math.floor(index / 3) * 680,
  };

/**
 * Thumbnail creation is an explicit image/visual need, not an AI planner preference.
 * Existing thumbnail nodes are always retained so restoring a workflow cannot discard work.
 */
export function briefNeedsThumbnailDesigner(brief = '', inputs: WorkflowInput[] | unknown = []) {
  const normalizedBrief = String(brief).toLowerCase();
  const visualIntent = /\b(thumbnail|cover art|cover image|image|images|photo|photos|visual|visuals|graphic|graphics|carousel|instagram|facebook|social post|poster)\b/;
  return visualIntent.test(normalizedBrief) || (Array.isArray(inputs) && inputs.some((input) => input?.type === 'image'));
}

/**
 * Makes the original seven-agent workflow shape deterministic. AI may supply naming,
 * layout, and edge copy, but it cannot omit core agents or break their standard flow.
 */
export function ensureCoreWorkflowAgents({
  brief = '',
  inputs = [],
  agents = [],
  connections = [],
  existingNodes = [],
  existingEdges = [],
}: EnsureCoreWorkflowOptions) {
  const requestedAgents = Array.isArray(agents) ? agents : [];
  const requestedConnections = Array.isArray(connections) ? connections : [];
  const savedNodes = Array.isArray(existingNodes) ? existingNodes : [];
  const savedEdges = Array.isArray(existingEdges) ? existingEdges : [];
  const blueprintByType = new Map<AgentType, BlueprintAgent>();

  requestedAgents.forEach((agent) => {
    if (isAgentType(agent?.agentId) && !blueprintByType.has(agent.agentId)) blueprintByType.set(agent.agentId, agent);
  });

  const savedByType = new Map<AgentType, CreatorAINode>();
  savedNodes.forEach((node) => {
    const type = node?.data?.agentType;
    if (isAgentType(type) && !savedByType.has(type)) savedByType.set(type, node);
  });

  const keepThumbnail = briefNeedsThumbnailDesigner(brief, inputs) || savedByType.has('thumbnail-designer');
  const requiredTypes: AgentType[] = [...CORE_AGENT_TYPES, ...(keepThumbnail ? ['thumbnail-designer' as AgentType] : [])];
  const occupiedIds = new Set(savedNodes.map((node) => node?.id).filter(Boolean));
  const nodeIdFor = (type: AgentType) => {
    const base = `node-${type}`;
    let id = base;
    let suffix = 2;
    while (occupiedIds.has(id)) id = `${base}-${suffix++}`;
    occupiedIds.add(id);
    return id;
  };

  const addedCoreAgentTypes: AgentType[] = [];
  const nodesByType = new Map<AgentType, CreatorAINode>();
  const normalizedNodes = requiredTypes.map((type, index) => {
    const definition = AGENT_DEFINITIONS[type];
    const saved = savedByType.get(type);
    const blueprint = blueprintByType.get(type);
    if (saved) {
      const savedData = saved.data as typeof saved.data & { capabilities?: string[] };
      const normalized = {
        ...saved,
        position: validPosition(saved.position) || defaultPosition(type, index),
        data: {
          ...saved.data,
          agentType: type,
          label: saved.data?.label || definition.name,
          description: saved.data?.description || definition.description,
          icon: saved.data?.icon || definition.icon,
          color: saved.data?.color || definition.color,
          capabilities: savedData.capabilities || definition.capabilities,
          status: saved.data?.status || 'idle',
        },
      } as CreatorAINode;
      nodesByType.set(type, normalized);
      return normalized;
    }

    if (CORE_AGENT_TYPES.includes(type as (typeof CORE_AGENT_TYPES)[number])) addedCoreAgentTypes.push(type);
    const normalized = {
      id: nodeIdFor(type),
      type: 'agent' as const,
      position: defaultPosition(type, index),
      data: {
        agentType: type,
        label: definition.name,
        description: definition.description,
        icon: definition.icon,
        color: definition.color,
        status: 'idle' as const,
        capabilities: definition.capabilities,
      },
    } as CreatorAINode;
    nodesByType.set(type, normalized);
    return normalized;
  });

  // Preserve unrelated saved nodes and their outputs too; only duplicate agent cards are normalized.
  const representedNodeIds = new Set(normalizedNodes.map((node) => node.id));
  const preservedNodes = savedNodes.filter((node) => !representedNodeIds.has(node.id) && !isAgentType(node?.data?.agentType));
  const nodes = [...normalizedNodes, ...preservedNodes];
  const validNodeIds = new Set(nodes.map((node) => node.id));
  const edges = savedEdges.filter((edge) => validNodeIds.has(edge?.source) && validNodeIds.has(edge?.target));
  const edgePairs = new Set(edges.map((edge) => `${edge.source}:${edge.target}`));

  const requestedConnection = (from: AgentType, to: AgentType) =>
    requestedConnections.find((connection) => connection?.from === from && connection?.to === to);

  const standardConnections = [
    ...STANDARD_CONNECTIONS,
    ...(keepThumbnail ? THUMBNAIL_CONNECTIONS : []),
  ];
  standardConnections.forEach((connection) => {
    const source = nodesByType.get(connection.from)?.id;
    const target = nodesByType.get(connection.to)?.id;
    if (!source || !target || edgePairs.has(`${source}:${target}`)) return;
    const wording = requestedConnection(connection.from, connection.to);
    edges.push({
      id: `edge-${connection.from}-${connection.to}`,
      source,
      target,
      label: typeof wording?.semantic === 'string' && wording.semantic.trim() ? wording.semantic.trim() : connection.semantic,
      data: {
        semantic: typeof wording?.semantic === 'string' && wording.semantic.trim() ? wording.semantic.trim() : connection.semantic,
        description: typeof wording?.description === 'string' && wording.description.trim() ? wording.description.trim() : connection.description,
      },
      type: 'smoothstep',
      animated: true,
      style: { stroke: '#7c8cff', strokeWidth: 2 },
    });
    edgePairs.add(`${source}:${target}`);
  });

  return { nodes, edges, addedCoreAgentTypes, hasThumbnailDesigner: keepThumbnail };
}
