import assert from 'node:assert/strict';
import test from 'node:test';
import { CORE_AGENT_TYPES, ensureCoreWorkflowAgents } from '../lib/workflow-core';

test('a one-card AI result is expanded into the complete seven-core workflow canvas', () => {
  const canvas = ensureCoreWorkflowAgents({
    brief: 'Turn this interview into a concise short-form video.',
    agents: [{ agentId: 'cinematic-teaser', position: { x: 900, y: 200 } }],
    connections: [],
  });

  assert.equal(canvas.nodes.length, CORE_AGENT_TYPES.length);
  assert.deepEqual(
    canvas.nodes.map((node) => node.data.agentType),
    [...CORE_AGENT_TYPES],
  );
  assert.equal(canvas.edges.length, CORE_AGENT_TYPES.length - 1);
  assert.equal(canvas.hasThumbnailDesigner, false);
  assert.equal(canvas.addedCoreAgentTypes.length, CORE_AGENT_TYPES.length);
  assert.deepEqual(
    canvas.nodes.find((node) => node.data.agentType === 'cinematic-teaser')?.position,
    { x: 430, y: 760 },
  );
});
