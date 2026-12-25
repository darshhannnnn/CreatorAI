import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';
import GeneratedVideo from '@/lib/models/GeneratedVideo';
import Asset from '@/lib/models/Asset';
import { getFlashModel } from '@/lib/gemini';
import { getUserGeminiKey } from '@/lib/api-key-utils';
import { isSafetyBlockedError, SAFETY_BLOCK_MESSAGE } from '@/lib/safety';

const MAX_CONTEXT = 24000;
const MAX_HISTORY = 8;

type ChatMessage = { role: 'user' | 'assistant'; content: string };

const clip = (value: unknown, length: number) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  return text.length > length ? `${text.slice(0, length)}…` : text;
};

/** Summarises the creator's workspace so answers are grounded in their own content. */
async function workspaceContext(userId: string) {
  const [workflows, videos, assets] = await Promise.all([
    ScriptWorkflow.find({ userId, studioKind: { $exists: false } }).sort({ updatedAt: -1 }).limit(8).lean(),
    GeneratedVideo.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
    Asset.find({ userId }).sort({ createdAt: -1 }).limit(60).lean(),
  ]);

  const assetCounts = assets.reduce<Record<string, number>>((counts, asset: any) => {
    counts[asset.kind] = (counts[asset.kind] || 0) + 1;
    return counts;
  }, {});

  const workflowLines = workflows.map((workflow: any) => {
    const agents = (workflow.nodes || [])
      .filter((node: any) => node.data?.result)
      .map((node: any) => `  - ${node.data.label || node.data.agentType} (${node.data.status}): ${clip(node.data.result, 900)}`)
      .join('\n');
    return `WORKFLOW "${workflow.name}" · status ${workflow.status} · updated ${new Date(workflow.updatedAt).toDateString()}
Brief: ${clip(workflow.brief, 1500)}
Agent results:
${agents || '  (not run yet)'}`;
  });

  const videoStatus = videos.reduce<Record<string, number>>((counts, video: any) => {
    counts[video.status || 'unknown'] = (counts[video.status || 'unknown'] || 0) + 1;
    return counts;
  }, {});

  return clip(`ASSETS: ${assets.length} files (${Object.entries(assetCounts).map(([kind, n]) => `${n} ${kind}`).join(', ') || 'none'})
Recent asset names: ${assets.slice(0, 15).map((asset: any) => asset.name).join(', ') || 'none'}
GENERATED CLIPS: ${videos.length} (${Object.entries(videoStatus).map(([status, n]) => `${n} ${status}`).join(', ') || 'none'})

${workflowLines.join('\n\n') || 'No workflows yet.'}`, MAX_CONTEXT);
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { messages } = await request.json() as { messages?: ChatMessage[] };
  const history = (messages || []).filter((message) => message?.content?.trim()).slice(-MAX_HISTORY);
  const question = history.at(-1);
  if (!question || question.role !== 'user') {
    return NextResponse.json({ error: 'Ask a question first' }, { status: 400 });
  }

  try {
    await connectDB();
    const context = await workspaceContext((session.user as any).id);
    const transcript = history.map((message) => `${message.role === 'user' ? 'CREATOR' : 'ASSISTANT'}: ${message.content}`).join('\n');
    const prompt = `You are Creator Intelligence, the assistant inside CreatorAI. You answer questions about this creator's own content,
assets, clips and production patterns, and suggest the next best move. Ground every answer in the workspace data below;
name the workflow, asset or agent result you used. If the data does not contain the answer, say so and suggest how to get it.
Keep answers short and scannable: a one-line answer, then up to 5 bullets. Plain text, no markdown headings, no tables.

CREATOR WORKSPACE
${context}

CONVERSATION
${transcript}
ASSISTANT:`;

    const apiKey = await getUserGeminiKey(session);
    const result = await getFlashModel(90000, apiKey || undefined).generateContent(prompt);
    return NextResponse.json({ success: true, reply: result.response.text().trim() });
  } catch (error) {
    if (isSafetyBlockedError(error)) {
      return NextResponse.json({ status: 'blocked_by_safety', error: SAFETY_BLOCK_MESSAGE }, { status: 422 });
    }
    console.error('Assistant error:', error);
    return NextResponse.json({ error: 'The assistant could not answer right now' }, { status: 500 });
  }
}
