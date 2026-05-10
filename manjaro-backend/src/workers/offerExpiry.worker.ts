import { Worker, Job, Queue } from 'bullmq';
import { bullMQConnection } from '@config/redis';
import { logger } from '@config/logger';
import { QueueName } from '@app-types/index';
import { prisma } from '@config/database';
import { pushNotification } from '@sockets/notification.socket';

export const offerExpiryWorker = new Worker(
  QueueName.OFFER_EXPIRY,
  async (job: Job) => {
    const { requestId } = job.data;
    logger.info(`Processing offer expiry for request: ${requestId}`);

    const request = await prisma.privateBookingRequest.findUnique({ where: { id: requestId } });
    if (!request) return;

    if (request.status !== 'OFFERED') {
      logger.debug(`Request ${requestId} is no longer in OFFERED state, skipping expiry`);
      return;
    }

    await prisma.privateBookingRequest.update({
      where: { id: requestId },
      data: { status: 'EXPIRED' },
    });

    // Notify traveler and guide
    await pushNotification(request.travelerId, {
      title: 'Offer Expired',
      body: 'A guide offer for your private trip request has expired',
      data: { requestId, type: 'OFFER_EXPIRED' },
    }).catch(() => {});

    logger.info(`Offer expired for request: ${requestId}`);
  },
  {
    connection: bullMQConnection,
    concurrency: 10,
    removeOnComplete: { count: 200 },
    removeOnFail: { count: 100 },
  },
);

offerExpiryWorker.on('completed', (job) => logger.debug(`Offer expiry job ${job.id} done`));
offerExpiryWorker.on('failed', (job, err) => logger.error(`Offer expiry job ${job?.id} failed`, err));

/**
 * Schedule an offer expiry job.
 * Call this when a guide submits an offer.
 */
export const scheduleOfferExpiry = async (requestId: string, expiresAt: Date) => {
  const queue = new Queue(QueueName.OFFER_EXPIRY, { connection: bullMQConnection });
  const delay = expiresAt.getTime() - Date.now();
  if (delay <= 0) return;
  await queue.add('expire-offer', { requestId }, { delay, jobId: `offer-expiry:${requestId}` });
  logger.info(`Scheduled offer expiry for request ${requestId} at ${expiresAt.toISOString()}`);
};
