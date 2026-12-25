// Adds a Thumbnail Designer node to an existing workflow (run from CreatorAI/): node scratch/add-thumbnail-node.mjs <workflowId>
import mongoose from 'mongoose';
import dns from 'node:dns';
process.loadEnvFile('.env.local');
dns.setServers(['8.8.8.8', '1.1.1.1']);
const workflowId = process.argv[2];
await mongoose.connect(process.env.MONGODB_URI);
const col = mongoose.connection.db.collection('scriptworkflows');
const wf = await col.findOne({ _id: new mongoose.Types.ObjectId(workflowId) });
if (wf.nodes.some((n) => n.data?.agentType === 'thumbnail-designer')) {
  console.log('already has a Thumbnail Designer node');
} else {
  const clip = wf.nodes.find((n) => n.data?.agentType === 'cinematic-teaser');
  const id = `node-${wf.nodes.length}`;
  await col.updateOne({ _id: wf._id }, {
    $push: {
      nodes: {
        id, type: 'agent',
        position: { x: (clip?.position?.x ?? 1200) + 400, y: clip?.position?.y ?? 200 },
        data: {
          agentType: 'thumbnail-designer', label: 'Thumbnail Designer', icon: 'Image', color: '#06B6D4', status: 'idle',
          description: 'The cover art - Writes title options and thumbnail concepts, then generates and edits thumbnails in the Photo Studio',
        },
      },
      edges: { id: `edge-${id}`, source: clip?.id ?? 'node-6', target: id, label: 'Clips and hooks', type: 'smoothstep', animated: true },
    },
  });
  console.log('added', id);
}
await mongoose.disconnect();
