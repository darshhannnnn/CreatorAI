// Generates demo raw footage for the hackathon video: one reference portrait of
// the creator, then several Veo 3.1 clips of her speaking the script.
// Run from CreatorAI/: node scratch/make-demo-footage.mjs <outDir>
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

process.loadEnvFile('.env.local');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
const media = new GoogleGenAI({ vertexai: true, project: process.env.GOOGLE_CLOUD_PROJECT, location: process.env.GOOGLE_CLOUD_MEDIA_LOCATION || 'us-central1' });
const global = new GoogleGenAI({ vertexai: true, project: process.env.GOOGLE_CLOUD_PROJECT, location: 'global' });

const LOOK = 'a friendly woman in her late twenties with shoulder-length dark curly hair, wearing a mustard knit beanie and a navy puffer jacket, standing on a rooftop at blue hour next to a phone mounted on a small tripod, city lights softly blurred behind her, first stars visible in a deep blue sky';

async function portrait() {
  const file = path.join(OUT, 'aria-reference.png');
  if (existsSync(file)) return readFileSync(file);
  for (const model of ['gemini-3.1-flash-image', 'gemini-3-pro-image', 'gemini-2.5-flash-image']) {
    try {
      const res = await global.models.generateContent({
        model,
        contents: `Photorealistic 16:9 medium shot of ${LOOK}. She looks into the camera like a vlogger recording a tutorial. Natural skin, cinematic but realistic, no text.`,
        config: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9' } },
      });
      const part = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
      if (part) {
        const buf = Buffer.from(part.inlineData.data, 'base64');
        writeFileSync(file, buf);
        console.log('portrait via', model);
        return buf;
      }
    } catch (e) { console.log('portrait fail', model, (e.message || '').slice(0, 120)); }
  }
  throw new Error('no portrait');
}

const LINES = [
  ['01-intro', 'Hey, I\'m Aria. Tonight I\'ll show you how to shoot the Milky Way with just your phone.'],
  ['02-flub', 'Trick one: put your phone on a tripod and... wait, no. Sorry, let me start that again.'],
  ['03-trick-one', 'Trick one: lock your phone on a tripod and turn on night mode for thirty seconds.'],
  ['04-trick-two', 'Trick two: tap to focus on the brightest star, then drop the exposure just a little.'],
  ['05-trick-three', 'Trick three: shoot about twenty minutes after sunset, when the sky turns deep blue.'],
];

async function clip(image, [name, line]) {
  const file = path.join(OUT, `${name}.mp4`);
  if (existsSync(file)) return console.log('skip', name);
  for (const model of ['veo-3.1-fast-generate-001', 'veo-3.1-generate-001']) {
    try {
      let op = await media.models.generateVideos({
        model,
        prompt: `Handheld vlog footage, medium shot, ${LOOK}. She talks directly to the camera in a warm, natural voice and says: "${line}" Subtle wind, quiet city ambience. No music, no on-screen text, no subtitles.`,
        image: { imageBytes: image.toString('base64'), mimeType: 'image/png' },
        config: { aspectRatio: '16:9', durationSeconds: 8, resolution: '720p', numberOfVideos: 1, generateAudio: true, personGeneration: 'allow_adult' },
      });
      const t0 = Date.now();
      while (!op.done && Date.now() - t0 < 8 * 60_000) {
        await new Promise((r) => setTimeout(r, 10_000));
        op = await media.operations.getVideosOperation({ operation: op });
      }
      const v = op.response?.generatedVideos?.[0]?.video;
      if (v?.videoBytes) {
        writeFileSync(file, Buffer.from(v.videoBytes, 'base64'));
        console.log('saved', name, model, Math.round((Date.now() - t0) / 1000) + 's');
        return;
      }
      console.log('no video', name, model, JSON.stringify(op.error || op.response?.raiMediaFilteredReasons || null).slice(0, 200));
    } catch (e) { console.log('clip fail', name, model, (e.message || '').slice(0, 200)); }
  }
}

const image = await portrait();
await Promise.all(LINES.map((l) => clip(image, l)));
console.log('done');
