import { QUEUES } from '@bulksms/shared';
import { Worker } from 'bullmq';
import IORedis from 'ioredis';

const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
// BullMQ workers need maxRetriesPerRequest: null so blocking commands are not cut off.
const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });

/**
 * Sends SMS batches. Phase 0 only proves the queue wiring; Phase 3 implements sending through
 * the SmsProvider interface (TermiiProvider), retries with backoff and status updates.
 */
const worker = new Worker(
  QUEUES.SMS_SEND,
  async (job) => {
    console.warn(`[worker] received job ${job.id} (${job.name}); sending is implemented in Phase 3`);
    return { skipped: true };
  },
  { connection, concurrency: 5 },
);

worker.on('ready', () => console.warn(`[worker] listening on queue "${QUEUES.SMS_SEND}" (${redisUrl})`));
worker.on('failed', (job, err) => console.error(`[worker] job ${job?.id} failed:`, err.message));

async function shutdown(signal: string) {
  console.warn(`[worker] ${signal} received, closing`);
  await worker.close();
  await connection.quit();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
