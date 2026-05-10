import sgMail from '@sendgrid/mail';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

sgMail.setApiKey(env.SENDGRID_API_KEY);

export interface SendEmailOptions {
  to: string | string[];
  subject?: string;
  text?: string;
  html?: string;
  templateId?: string;
  dynamicTemplateData?: Record<string, unknown>;
  attachments?: Array<{
    content: string;
    filename: string;
    type: string;
    disposition: string;
  }>;
}

export const sendEmail = async (options: SendEmailOptions): Promise<boolean> => {
  try {
    const msg: sgMail.MailDataRequired = {
      to: options.to,
      from: {
        email: env.SENDGRID_FROM_EMAIL,
        name: env.SENDGRID_FROM_NAME,
      },
      subject: options.subject,
      text: options.text,
      html: options.html,
      templateId: options.templateId,
      dynamicTemplateData: options.dynamicTemplateData,
      attachments: options.attachments,
    };

    await sgMail.send(msg);
    logger.info('Email sent', { to: options.to, templateId: options.templateId });
    return true;
  } catch (error) {
    logger.error('SendGrid error:', error);
    return false;
  }
};

// ============================================================
// Transactional Email Templates
// ============================================================

export const sendWelcomeEmail = (to: string, name: string): Promise<boolean> =>
  sendEmail({
    to,
    templateId: env.SENDGRID_TEMPLATE_WELCOME,
    dynamicTemplateData: { name, year: new Date().getFullYear() },
  });

export const sendPasswordResetEmail = (
  to: string,
  resetUrl: string,
  name: string
): Promise<boolean> =>
  sendEmail({
    to,
    templateId: env.SENDGRID_TEMPLATE_RESET_PASSWORD,
    dynamicTemplateData: { name, reset_url: resetUrl, expiry: '10 minutes' },
  });

export const sendBookingConfirmationEmail = (
  to: string,
  bookingData: Record<string, unknown>
): Promise<boolean> =>
  sendEmail({
    to,
    templateId: env.SENDGRID_TEMPLATE_BOOKING_CONFIRM,
    dynamicTemplateData: bookingData,
  });

export const sendKycApprovedEmail = (
  to: string,
  name: string
): Promise<boolean> =>
  sendEmail({
    to,
    templateId: env.SENDGRID_TEMPLATE_KYC_APPROVED,
    dynamicTemplateData: { name },
  });

export const sendPayoutEmail = (
  to: string,
  payoutData: Record<string, unknown>
): Promise<boolean> =>
  sendEmail({
    to,
    templateId: env.SENDGRID_TEMPLATE_PAYOUT,
    dynamicTemplateData: payoutData,
  });

export const sendStaffInviteEmail = (
  to: string,
  inviteData: { name: string; inviteUrl: string; role: string }
): Promise<boolean> =>
  sendEmail({
    to,
    templateId: env.SENDGRID_TEMPLATE_STAFF_INVITE,
    dynamicTemplateData: inviteData,
  });

export const sendBroadcastEmail = (
  recipients: string[],
  subject: string,
  html: string
): Promise<boolean> =>
  sendEmail({ to: recipients, subject, html });

// ─── Namespace export (for object-style usage) ───────────────────────────────
export const sendgridService = {
  sendEmail,
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendBookingConfirmationEmail,
  sendKycApprovedEmail,
  sendPayoutEmail,
  sendStaffInviteEmail,
  sendBroadcastEmail,
};
