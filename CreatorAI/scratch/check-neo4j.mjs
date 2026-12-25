// Checks the Neo4j Aura connection and counts CreatorAI graph nodes (run from CreatorAI/).
import neo4j from 'neo4j-driver';
process.loadEnvFile('.env.local');
const driver = neo4j.driver(process.env.NEO4J_URI, neo4j.auth.basic(process.env.NEO4J_USERNAME, process.env.NEO4J_PASSWORD));
try {
  const info = await driver.getServerInfo();
  console.log('connected:', info.address, info.agent);
  const session = driver.session({ database: process.env.NEO4J_DATABASE });
  const res = await session.run('MATCH (n) RETURN labels(n)[0] AS label, count(*) AS c ORDER BY c DESC');
  console.log('nodes:', res.records.map((r) => `${r.get('label')}=${r.get('c')}`).join(', ') || 'empty database');
  await session.close();
} catch (e) {
  console.log('FAIL', e.code, e.message.split('\n')[0]);
} finally {
  await driver.close();
}
