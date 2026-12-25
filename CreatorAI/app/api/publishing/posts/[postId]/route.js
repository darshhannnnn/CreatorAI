import mongoose from 'mongoose';
import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import dbConnect from '@/lib/mongodb';
import PublishPost from '@/lib/models/PublishPost';
import { cancelPublication } from '@/lib/publishing/queue';

export async function DELETE(_request, { params }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

  const postId = (await params).postId;
  if (!mongoose.isValidObjectId(postId)) return NextResponse.json({ error: 'Invalid post' }, { status: 400 });

  await dbConnect();
  // The atomic state transition prevents a worker from claiming this post after cancellation.
  const post = await PublishPost.findOneAndUpdate(
    { _id: postId, userId: session.user.id, status: { $in: ['pending_approval', 'approved', 'queued'] } },
    { $set: { status: 'cancelled' } },
    { new: true }
  );
  if (!post) return NextResponse.json({ error: 'Only unposted scheduled items can be cancelled' }, { status: 409 });

  try {
    await cancelPublication(post._id);
  } catch {
    // A worker will also skip the job because the post is no longer queued.
  }

  return NextResponse.json({ data: { id: String(post._id), status: post.status } });
}
