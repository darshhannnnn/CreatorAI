// Probes which Gemini text and image models work on Vertex AI with ADC.
// Run from CreatorAI/: node scratch/probe-vertex.mjs
import { createVertex } from '@ai-sdk/google-vertex';
import { generateText, generateObject } from 'ai';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

process.loadEnvFile('.env.local');
const project = process.env.GOOGLE_CLOUD_PROJECT;
const vertex = createVertex({ project, location: process.env.GOOGLE_CLOUD_LOCATION || 'global' });
const thinking = { thinkingConfig: { thinkingLevel: 'high', includeThoughts: false } };

const textModels = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-pro-preview'];
for (const id of textModels) {
  const t0 = Date.now();
  try {
    const { text } = await generateText({ model: vertex(id), prompt: 'Reply with exactly: OK', maxRetries: 0 });
    const { object } = await generateObject({
      model: vertex(id), maxRetries: 0, providerOptions: { google: thinking, vertex: thinking },
      schema: z.object({ hooks: z.array(z.string()) }), prompt: 'Write 3 short hooks for a video about saving money.',
    });
    console.log(`TEXT PASS ${id} "${text.trim()}" hooks=${object.hooks.length} ${Date.now() - t0}ms`);
  } catch (e) {
    console.log(`TEXT FAIL ${id} ${e.statusCode ?? ''} ${(e.message || '').split('\n')[0].slice(0, 140)}`);
  }
}

for (const [id, location] of [['gemini-3.1-flash-image', 'global'], ['gemini-3-pro-image', 'global'], ['imagen-4.0-fast-generate-001', 'us-central1']]) {
  const ai = new GoogleGenAI({ vertexai: true, project, location });
  const t0 = Date.now();
  try {
    let bytes;
    if (id.startsWith('imagen')) {
      const r = await ai.models.generateImages({ model: id, prompt: 'A clean YouTube thumbnail of a piggy bank on a desk, bold colors', config: { numberOfImages: 1, aspectRatio: '16:9' } });
      bytes = r.generatedImages?.[0]?.image?.imageBytes;
    } else {
      const r = await ai.models.generateContent({ model: id, contents: 'A clean YouTube thumbnail of a piggy bank on a desk, bold colors', config: { responseModalities: ['IMAGE', 'TEXT'] } });
      bytes = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData?.data;
    }
    console.log(`IMAGE ${bytes ? 'PASS' : 'EMPTY'} ${id}@${location} ${bytes ? Math.round(bytes.length * 0.75 / 1024) + 'KB' : ''} ${Date.now() - t0}ms`);
  } catch (e) {
    console.log(`IMAGE FAIL ${id}@${location} ${(e.message || '').split('\n')[0].slice(0, 160)}`);
  }
}
