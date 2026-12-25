import mongoose from 'mongoose';
import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth-options';
import dbConnect from '@/lib/mongodb';
import PublishPost from '@/lib/models/PublishPost';
import SocialConnection from '@/lib/models/SocialConnection';
import { MetaError } from '@/lib/publishing/meta-graph';
import { publishToMeta } from '@/lib/publishing/publish-to-meta';

export async function POST(_request, { params }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  const postId = (await params).postId;
  if (!mongoose.isValidObjectId(postId)) return NextResponse.json({ error: 'Invalid post' }, { status: 400 });

  await dbConnect();
  const post = await PublishPost.findOneAndUpdate(
    { _id: postId, userId: session.user.id, status: 'approved', scheduledFor: { $lte: new Date() } },
    { $set: { status: 'publishing' }, $inc: { attempts: 1 } },
    { new: true }
  );
  if (!post) return NextResponse.json({ error: 'That post is not approved and due for publishing' }, { status: 409 });

  const connection = await SocialConnection.findOne({ _id: post.connectionId, userId: session.user.id, status: 'active' }).select('+accessToken');
  if (!connection) {
    post.status = 'failed';
    post.lastError = { category: 'AUTH_EXPIRED', message: 'The publishing account is disconnected', at: new Date() };
    await post.save();
    return NextResponse.json({ error: 'The publishing account is disconnected' }, { status: 409 });
  }

  try {
    const result = await publishToMeta({ connection, caption: post.caption, media: post.media });
    post.status = 'published';
    post.platformPostId = result.platformPostId;
    post.platformUrl = result.platformUrl;
    post.publishedAt = new Date();
    post.lastError = undefined;
    await post.save();
    return NextResponse.json({ data: { id: String(post._id), status: post.status, platformUrl: post.platformUrl } });
  } catch (error) {
    post.status = 'failed';
    post.lastError = { category: error instanceof MetaError ? error.category : 'PERMANENT', message: error.message, at: new Date() };
    await post.save();
    return NextResponse.json({ error: 'Publishing failed. Check the post and connected account before retrying.' }, { status: 502 });
  }
}
