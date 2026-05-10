import { logger } from '@config/logger';
import { emailWorker } from './email.worker';
import { checkoutWorker } from './checkout.worker';
import { offerExpiryWorker } from './offerExpiry.worker';

const workers = [emailWorker, checkoutWorker, offerExpiryWorker];

export const startWorkers = () => {
  logger.info(`Starting ${workers.length} BullMQ workers...`);
  workers.forEach((w) => logger.info(`  ✓ Worker [${w.name}] running`));
};

export const stopWorkers = async () => {
  logger.info('Stopping all workers...');
  await Promise.all(workers.map((w) => w.close()));
  logger.info('All workers stopped');
};

export { emailWorker, checkoutWorker, offerExpiryWorker };
