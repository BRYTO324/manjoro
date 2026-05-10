import { Worker, Job } from 'bullmq';
import { bullMQConnection } from '@config/redis';
import { sendgridService } from '@integrations/sendgrid/sendgrid.service';
import { logger } from '@config/logger';
import { QueueName } from '@app-types/index';

export const emailWorker = new Worker(
  QueueName.EMAIL,
  async (job: Job) => {
    const { type, data } = job.data;
    logger.debug(`Processing email job: ${type}`, { jobId: job.id });

    switch (type) {
      case 'WELCOME':
        await sendgridService.sendWelcomeEmail(data.email, data.name);
        break;

      case 'PASSWORD_RESET':
        await sendgridService.sendPasswordResetEmail(data.email, data.name, data.resetUrl);
        break;

      case 'BOOKING_CONFIRMATION':
        await sendgridService.sendBookingConfirmationEmail(data.email, data.name, data.booking);
        break;

      case 'KYC_APPROVED':
        await sendgridService.sendKycApprovedEmail(data.email, data.name);
        break;

      case 'PAYOUT':
        await sendgridService.sendPayoutEmail(data.email, data.name, data.amount, data.currency);
        break;

      case 'STAFF_INVITE':
        await sendgridService.sendStaffInviteEmail(data.email, data.name, data.tempPassword);
        break;

      case 'BROADCAST':
        for (const email of data.recipients as string[]) {
          await sendgridService.sendEmail({ to: email, subject: data.subject, html: data.html }).catch((e) =>
            logger.warn(`Broadcast email failed for ${email}`, e),
          );
        }
        break;

      case 'GENERIC':
        await sendgridService.sendEmail({ to: data.to, subject: data.subject, html: data.html, text: data.text });
        break;

      default:
        logger.warn(`Unknown email job type: ${type}`);
    }
  },
  {
    connection: bullMQConnection,
    concurrency: 10,
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  },
);

emailWorker.on('completed', (job) => logger.debug(`Email job ${job.id} completed`));
emailWorker.on('failed', (job, err) => logger.error(`Email job ${job?.id} failed`, err));
