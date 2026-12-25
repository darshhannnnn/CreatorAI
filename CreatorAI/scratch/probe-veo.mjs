// Starts one short Veo clip on Vertex AI, polls it, and saves the result.
// Run from CreatorAI/: node scratch/probe-veo.mjs
import { writeFileSync } from 'node:fs';
import { GoogleGenAI } from '@google/genai';

process.loadEnvFile('.env.local');
const ai = new GoogleGenAI({
  vertexai: true,
  project: process.env.GOOGLE_CLOUD_PROJECT,
  location: process.env.GOOGLE_CLOUD_MEDIA_LOCATION || 'us-central1',
});

const candidates = ['veo-3.1-fast-generate-001', 'veo-3.1-fast-generate-preview', 'veo-3.1-generate-001', 'veo-3.1-lite-generate-preview'];
let operation, model;
for (const id of candidates) {
  try {
    operation = await ai.models.generateVideos({
      model: id,
      prompt: 'Vertical 9:16 close-up of a ceramic piggy bank on a wooden desk, coins drop in, warm soft light',
      config: { aspectRatio: '9:16', durationSeconds: 4, resolution: '720p', numberOfVideos: 1 },
    });
    model = id;
    console.log(`START PASS ${id} op=${operation.name?.split('/').slice(-1)[0]}`);
    break;
  } catch (e) {
    console.log(`START FAIL ${id} ${(e.message || '').split('\n')[0].slice(0, 150)}`);
  }
}
if (!operation) process.exit(1);

const t0 = Date.now();
while (!operation.done && Date.now() - t0 < 6 * 60_000) {
  await new Promise((r) => setTimeout(r, 10_000));
  operation = await ai.operations.getVideosOperation({ operation });
}
const video = operation.response?.generatedVideos?.[0]?.video;
console.log(`DONE ${model} after ${Math.round((Date.now() - t0) / 1000)}s error=${JSON.stringify(operation.error ?? null)} hasBytes=${!!video?.videoBytes} uri=${video?.uri ?? 'none'} mime=${video?.mimeType}`);
if (video?.videoBytes) {
  writeFileSync('scratch/veo-test.mp4', Buffer.from(video.videoBytes, 'base64'));
  console.log('SAVED scratch/veo-test.mp4');
}
