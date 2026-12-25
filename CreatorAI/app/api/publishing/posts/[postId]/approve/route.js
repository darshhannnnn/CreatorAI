import mongoose from 'mongoose';
import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import dbConnect from '@/lib/mongodb';
import PublishPost from '@/lib/models/PublishPost';
import { enqueuePublication } from '@/lib/publishing/queue';

export async function POST(_request, { params }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  const postId = (await params).postId;
  if (!mongoose.isValidObjectId(postId)) return NextResponse.json({ error: 'Invalid post' }, { status: 400 });
  await dbConnect();
  const post = await PublishPost.findOneAndUpdate(
    { _id: postId, userId: session.user.id, status: 'pending_approval' },
    { $set: { status: 'queued', 'approval.approvedBy': session.user.id, 'approval.approvedAt': new Date() } },
    { new: true }
  );
  if (!post) return NextResponse.json({ error: 'That post is not waiting for approval' }, { status: 409 });
  try {
    await enqueuePublication(post);
  } catch {
    post.status = 'approved';
    await post.save();
    return NextResponse.json({ error: 'The scheduling queue is unavailable. Start Redis and the publishing worker, then approve again.' }, { status: 503 });
  }
  return NextResponse.json({ data: { id: String(post._id), status: post.status } });
}
