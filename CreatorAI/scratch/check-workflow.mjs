// Prints what is stored for the test user's workflows (run from CreatorAI/).
import mongoose from 'mongoose';
import dns from 'node:dns';
process.loadEnvFile('.env.local');
process.loadEnvFile('.env.test.local');
dns.setServers(['8.8.8.8', '1.1.1.1']);
await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const user = await db.collection('users').findOne({ email: process.env.TEST_USER_EMAIL }, { projection: { _id: 1, email: 1 } });
console.log('user:', user?.email, String(user?._id));
const wfs = await db.collection('scriptworkflows').find({ userId: { $in: [String(user?._id), user?._id] } }).toArray();
for (const wf of wfs) {
  console.log(`\nworkflow ${wf._id} "${wf.name}" status=${wf.status} updated=${wf.updatedAt?.toISOString()} strategy=${wf.strategy ? wf.strategy.length + ' chars' : 'none'}`);
  for (const n of wf.nodes) {
    const r = n.data?.result;
    console.log(`  ${n.id} ${n.data?.label}: status=${n.data?.status ?? 'idle'} result=${r ? Object.keys(r).length + ' keys' : 'none'}${n.data?.generatedVideos ? ' videos=' + Object.keys(n.data.generatedVideos).length : ''}`);
  }
}
const videos = await db.collection('generatedvideos').find({ userId: { $in: [String(user?._id), user?._id] } }).project({ localPath: 1, status: 1, promptKey: 1 }).toArray();
console.log('\nvideos:', videos.map(v => `${v.promptKey} ${v.status} ${v.localPath}`));
await mongoose.disconnect();
