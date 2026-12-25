import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import connectDB from '@/lib/mongodb';
import ScriptWorkflow from '@/lib/models/ScriptWorkflow';

const TYPES = {
  images: { agentType: 'thumbnail-designer', label: 'Image Designer' },
  videos: { agentType: 'cinematic-teaser', label: 'Video Generator' },
};

async function getUserId() {
  const session = await getServerSession(authOptions);
  return session?.user?.id;
}

export async function GET(request) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get('kind');
  if (!TYPES[kind]) return NextResponse.json({ error: 'Invalid studio kind' }, { status: 400 });
  await connectDB();
  const id = searchParams.get('id');
  if (id && !/^[a-f\d]{24}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid project id' }, { status: 400 });
  }
  const query = { userId, studioKind: kind, ...(id ? { _id: id } : {}) };
  const [workflow, drafts] = await Promise.all([
    ScriptWorkflow.findOne(query).sort({ updatedAt: -1 }).lean(),
    ScriptWorkflow.find({ userId, studioKind: kind }).sort({ updatedAt: -1 }).lean(),
  ]);
  return NextResponse.json({ success: true, workflow, drafts });
}

export async function POST(request) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { kind } = await request.json();
  if (!TYPES[kind]) return NextResponse.json({ error: 'Invalid studio kind' }, { status: 400 });
  await connectDB();
  const agent = TYPES[kind];
  const workflow = await ScriptWorkflow.create({
    userId,
    studioKind: kind,
    name: `${agent.label} project`,
    description: `Standalone ${kind} studio project`,
    brief: kind === 'images' ? 'Create a social media image.' : 'Create a short video.',
    status: 'draft',
    nodes: [{
      id: `studio-${kind}`, type: 'agent', position: { x: 0, y: 0 },
      data: { agentType: agent.agentType, label: agent.label, status: 'idle' },
    }],
    edges: [],
    inputs: {},
  });
  return NextResponse.json({ success: true, workflow });
}
