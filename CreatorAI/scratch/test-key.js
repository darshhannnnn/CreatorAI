import { GoogleGenAI } from '@google/genai';

process.loadEnvFile('.env.local');
const apiKey = process.env.GOOGLE_GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey });

async function test() {
  const models = ['gemini-3.8-flash', 'gemini-3.1-pro-preview', 'gemini-3.5-flash-lite'];
  for (const model of models) {
    try {
      console.log(`Testing model ${model}...`);
      const response = await ai.models.generateContent({
        model: model,
        contents: 'Hello CreatorAI! Confirm GCP integration.',
      });
      console.log(`✅ Success with ${model}:`);
      console.log(response.text);
      break;
    } catch (err) {
      console.error(`❌ ${model} failed:`, err.message);
    }
  }
}

test();
