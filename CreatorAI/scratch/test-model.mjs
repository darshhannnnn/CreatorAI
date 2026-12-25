import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const apiKey = process.env.GOOGLE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
console.log('Using API key starting with:', apiKey?.slice(0, 8));

const genAI = new GoogleGenerativeAI(apiKey);
const model = genAI.getGenerativeModel({ model: 'gemini-3.6-flash' });

try {
  const result = await model.generateContent('Say hello in 3 words');
  console.log('✅ Response from gemini-3.6-flash:', result.response.text().trim());
} catch (err) {
  console.error('❌ Error:', err.message);
}
