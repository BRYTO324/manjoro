import { Worker, Job } from 'bullmq';
import { bullMQConnection } from '@config/redis';
import { logger } from '@config/logger';
import { QueueName } from '@app-types/index';
import { prisma } from '@config/database';
import { completeReservation } from '@modules/stays/stays.service';

export const checkoutWorker = new Worker(
  QueueName.STAY_CHECKOUT,
  async (job: Job) => {
    const { reservationId } = job.data;
    logger.info(`Auto-checkout triggered for reservation: ${reservationId}`);

    const reservation = await prisma.stayReservation.findUnique({ where: { id: reservationId } });
    if (!reservation) {
      logger.warn(`Checkout job: reservation ${reservationId} not found`);
      return;
    }

    if (reservation.status === 'COMPLETED') {
      logger.debug(`Reservation ${reservationId} already completed, skipping`);
      return;
    }

    // Use a system-level call (pass null as provider for auto-trigger)
    await completeReservation('SYSTEM', reservationId, false);
    logger.info(`Auto-checkout completed for reservation: ${reservationId}`);
  },
  {
    connection: bullMQConnection,
    concurrency: 5,
    removeOnComplete: { count: 200 },
    removeOnFail: { count: 100 },
  },
);

checkoutWorker.on('completed', (job) => logger.debug(`Checkout job ${job.id} done`));
checkoutWorker.on('failed', (job, err) => logger.error(`Checkout job ${job?.id} failed`, err));

/**
 * Schedule an auto-checkout job for a stay reservation.
 * Called when a reservation is created.
 */
export const scheduleAutoCheckout = async (reservationId: string, checkoutDate: Date) => {
  const { Queue } = await import('bullmq');
  const queue = new Queue(QueueName.STAY_CHECKOUT, { connection: bullMQConnection });
  const delay = checkoutDate.getTime() - Date.now();
  if (delay <= 0) {
    logger.warn(`Checkout date already passed for reservation ${reservationId}`);
    return;
  }
  await queue.add('auto-checkout', { reservationId }, { delay, jobId: `checkout:${reservationId}` });
  logger.info(`Scheduled auto-checkout for reservation ${reservationId} at ${checkoutDate.toISOString()}`);
};
