import dbConnect from '../mongodb';
import PublishPost from '../models/PublishPost';
import SocialConnection from '../models/SocialConnection';
import { MetaError } from './meta-graph';
import { publishToMeta } from './publish-to-meta';

export const publishDuePost = async (postId) => {
  await dbConnect();
  const post = await PublishPost.findOneAndUpdate(
    { _id: postId, status: 'queued', scheduledFor: { $lte: new Date() } },
    { $set: { status: 'publishing' }, $inc: { attempts: 1 } },
    { new: true }
  );
  if (!post) return { skipped: true };

  const connection = await SocialConnection.findOne({ _id: post.connectionId, userId: post.userId, platform: post.platform, status: 'active' }).select('+accessToken');
  if (!connection) {
    post.status = 'failed';
    post.lastError = { category: 'AUTH_EXPIRED', message: 'The publishing account is disconnected', at: new Date() };
    await post.save();
    return { failed: true, category: 'AUTH_EXPIRED' };
  }

  try {
    const result = await publishToMeta({ connection, caption: post.caption, media: post.media });
    post.status = 'published';
    post.platformPostId = result.platformPostId;
    post.platformUrl = result.platformUrl;
    post.publishedAt = new Date();
    post.lastError = undefined;
    await post.save();
    return { published: true, postId: String(post._id) };
  } catch (error) {
    const category = error instanceof MetaError ? error.category : 'PERMANENT';
    post.lastError = { category, message: error.message, at: new Date() };

    if (category === 'RETRYABLE_TRANSIENT' || category === 'RETRYABLE_RATE_LIMIT') {
      // BullMQ retries the same job. Return it to the queue state so that retry can claim it.
      post.status = 'queued';
      await post.save();
      throw error;
    }

    if (category === 'AUTH_EXPIRED') {
      connection.status = 'expired';
      connection.lastError = error.message;
      await connection.save();
    }

    post.status = 'failed';
    await post.save();
    return { failed: true, category };
  }
};
