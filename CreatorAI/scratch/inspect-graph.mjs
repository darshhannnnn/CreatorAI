// Prints a workflow's asset graph from Neo4j (run from CreatorAI/): node scratch/inspect-graph.mjs <workflowId>
import neo4j from 'neo4j-driver';
process.loadEnvFile('.env.local');
const workflowId = process.argv[2];
const driver = neo4j.driver(process.env.NEO4J_URI, neo4j.auth.basic(process.env.NEO4J_USERNAME, process.env.NEO4J_PASSWORD));
const session = driver.session({ database: process.env.NEO4J_DATABASE });
const scope = '(n.workflowId = $w OR $w IN coalesce(n.workflowIds, []))';
const nodes = await session.run(`MATCH (n) WHERE ${scope} AND NOT n:State RETURN labels(n)[0] AS l, n.name AS name, n.timestamp AS ts ORDER BY l, name`, { w: workflowId });
for (const r of nodes.records) console.log(`${r.get('l').padEnd(10)} ${r.get('name') ?? ''}${r.get('ts') ? '  [' + r.get('ts') + ']' : ''}`);
const rels = await session.run(`MATCH (n)-[r:RELATES_TO]->(m) WHERE ${scope} RETURN n.name AS a, r.type AS t, m.name AS b`, { w: workflowId });
console.log('\nRELATES_TO links:');
for (const r of rels.records) console.log(`  ${r.get('a')} -${r.get('t')}-> ${r.get('b')}`);
await session.close();
await driver.close();
