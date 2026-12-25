import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import dbConnect from '@/lib/mongodb';
import PublishPost from '@/lib/models/PublishPost';
import SocialConnection from '@/lib/models/SocialConnection';

const present = (post) => ({
  id: String(post._id), connectionId: String(post.connectionId), platform: post.platform,
  title: post.title, caption: post.caption, media: post.media, scheduledFor: post.scheduledFor,
  timezone: post.timezone, status: post.status, platformUrl: post.platformUrl,
  publishedAt: post.publishedAt, lastError: post.lastError || null, createdAt: post.createdAt
});

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  await dbConnect();
  const posts = await PublishPost.find({ userId: session.user.id }).sort({ scheduledFor: 1 }).limit(100);
  return NextResponse.json({ data: { posts: posts.map(present) } });
}

export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || !mongoose.isValidObjectId(body.connectionId)) return NextResponse.json({ error: 'A publishing account is required' }, { status: 400 });
  if (typeof body.caption !== 'string' || !body.caption.trim() || body.caption.length > 5000) return NextResponse.json({ error: 'A caption is required and must be under 5,000 characters' }, { status: 400 });
  if (!Array.isArray(body.media) || body.media.some((item) => typeof item?.url !== 'string' || !/^https:\/\//i.test(item.url))) return NextResponse.json({ error: 'Each image needs a secure URL' }, { status: 400 });

  const scheduledFor = new Date(body.scheduledFor);
  if (Number.isNaN(scheduledFor.getTime()) || scheduledFor <= new Date()) return NextResponse.json({ error: 'Choose a future publishing time' }, { status: 400 });
  if (typeof body.timezone !== 'string' || !body.timezone.trim()) return NextResponse.json({ error: 'A timezone is required' }, { status: 400 });

  await dbConnect();
  const connection = await SocialConnection.findOne({ _id: body.connectionId, userId: session.user.id, status: 'active' });
  if (!connection) return NextResponse.json({ error: 'That publishing account is no longer connected' }, { status: 404 });
  if (connection.platform === 'instagram' && body.media.length !== 1) return NextResponse.json({ error: 'An Instagram image post needs exactly one image' }, { status: 400 });

  const idempotencyKey = request.headers.get('idempotency-key') || `creatorai:${crypto.randomUUID()}`;
  const existing = await PublishPost.findOne({ idempotencyKey, userId: session.user.id });
  if (existing) return NextResponse.json({ data: { post: present(existing) }, duplicate: true });

  const post = await PublishPost.create({
    userId: session.user.id, connectionId: connection._id, platform: connection.platform,
    title: typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '',
    caption: body.caption.trim(), media: body.media.map((item, index) => ({ url: item.url, publicId: item.publicId || null, type: 'image', order: index })),
    scheduledFor, timezone: body.timezone.trim(), status: 'pending_approval', idempotencyKey
  });
  return NextResponse.json({ data: { post: present(post) } }, { status: 201 });
}
