import { Queue } from 'bullmq';

export const publishingQueueName = 'creatorai-meta-publishing';

export const redisConnection = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: Number(process.env.REDIS_PORT || 6379),
  ...(process.env.REDIS_PASSWORD ? { password: process.env.REDIS_PASSWORD } : {})
};

const queue = new Queue(publishingQueueName, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2_000 },
    removeOnComplete: { age: 24 * 60 * 60, count: 1000 },
    removeOnFail: { age: 7 * 24 * 60 * 60 }
  }
});

const jobId = (postId) => `publish-${postId}`;

export const enqueuePublication = async (post) => {
  const delay = Math.max(0, new Date(post.scheduledFor).getTime() - Date.now());
  await queue.add('publish', { postId: String(post._id) }, { jobId: jobId(post._id), delay });
};

export const cancelPublication = async (postId) => {
  const job = await queue.getJob(jobId(postId));
  if (job) await job.remove();
};
