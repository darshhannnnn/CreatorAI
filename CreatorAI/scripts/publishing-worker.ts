import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();

const start = async () => {
  // These imports are deliberately delayed: their modules need the environment above.
  const { Worker } = await import('bullmq');
  const { publishDuePost } = await import('../lib/publishing/publish-job.js');
  const { publishingQueueName, redisConnection } = await import('../lib/publishing/queue.js');

  const worker = new Worker(
    publishingQueueName,
    async (job) => publishDuePost(job.data.postId),
    { connection: redisConnection }
  );

  worker.on('completed', (job) => console.log(`Publishing job ${job.id} completed`));
  worker.on('failed', (job, error) => console.error(`Publishing job ${job?.id || 'unknown'} failed:`, error.message));

  const shutdown = async () => {
    await worker.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

start().catch((error) => {
  console.error('CreatorAI publishing worker could not start:', error.message);
  process.exitCode = 1;
});
