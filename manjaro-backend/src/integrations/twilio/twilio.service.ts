import twilio from 'twilio';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

const twilioClient = twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);

// ============================================================
// SMS Service
// ============================================================

export const sendSms = async (to: string, message: string): Promise<boolean> => {
  try {
    const result = await twilioClient.messages.create({
      body: message,
      from: env.TWILIO_PHONE_NUMBER,
      to,
    });
    logger.info('SMS sent', { to, sid: result.sid });
    return true;
  } catch (error) {
    logger.error('Twilio SMS error:', { to, error });
    return false;
  }
};

// ============================================================
// Voice Call Service (for Panic/Emergency)
// ============================================================

export const makeVoiceCall = async (
  to: string,
  twimlUrl: string
): Promise<boolean> => {
  try {
    const call = await twilioClient.calls.create({
      url: twimlUrl,
      to,
      from: env.TWILIO_PHONE_NUMBER,
    });
    logger.warn('Emergency voice call initiated', { to, callSid: call.sid });
    return true;
  } catch (error) {
    logger.error('Twilio call error:', { to, error });
    return false;
  }
};

// ============================================================
// OTP Verification (Twilio Verify)
// ============================================================

export const sendOtpToPhone = async (phone: string): Promise<boolean> => {
  if (!env.TWILIO_VERIFY_SERVICE_SID) {
    logger.warn('Twilio Verify SID not configured');
    return false;
  }
  try {
    await twilioClient.verify.v2
      .services(env.TWILIO_VERIFY_SERVICE_SID)
      .verifications.create({ to: phone, channel: 'sms' });
    return true;
  } catch (error) {
    logger.error('Twilio OTP error:', error);
    return false;
  }
};

export const verifyOtpCode = async (
  phone: string,
  code: string
): Promise<boolean> => {
  if (!env.TWILIO_VERIFY_SERVICE_SID) return false;
  try {
    const check = await twilioClient.verify.v2
      .services(env.TWILIO_VERIFY_SERVICE_SID)
      .verificationChecks.create({ to: phone, code });
    return check.status === 'approved';
  } catch {
    return false;
  }
};

// ============================================================
// Panic Alert — High Priority SMS Burst
// ============================================================

export interface EmergencyContact {
  name: string;
  phone: string;
  relationship?: string;
}

export const broadcastPanicAlert = async (
  travelerName: string,
  location: { latitude: number; longitude: number; address?: string },
  contacts: EmergencyContact[],
  bookingRef?: string
): Promise<{ sent: string[]; failed: string[] }> => {
  const mapLink = `https://maps.google.com/?q=${location.latitude},${location.longitude}`;
  const message = [
    `🚨 EMERGENCY ALERT — Manjaro Platform`,
    `Traveler: ${travelerName}`,
    `Location: ${location.address ?? mapLink}`,
    `Map: ${mapLink}`,
    bookingRef ? `Booking: ${bookingRef}` : '',
    `Please respond immediately.`,
  ]
    .filter(Boolean)
    .join('\n');

  const sent: string[] = [];
  const failed: string[] = [];

  await Promise.allSettled(
    contacts.map(async (contact) => {
      const success = await sendSms(contact.phone, message);
      if (success) sent.push(contact.phone);
      else failed.push(contact.phone);
    })
  );

  logger.warn('Panic alert broadcast complete', {
    traveler: travelerName,
    sent: sent.length,
    failed: failed.length,
  });

  return { sent, failed };
};

// ============================================================
// Booking SMS Notifications
// ============================================================

export const sendBookingConfirmationSms = (
  to: string,
  bookingRef: string,
  serviceName: string
): Promise<boolean> =>
  sendSms(
    to,
    `Booking confirmed! Ref: ${bookingRef} for "${serviceName}". Check your Manjaro app for details.`
  );

export const sendRideAssignedSms = (
  to: string,
  driverName: string,
  vehiclePlate: string,
  estimatedTime: string
): Promise<boolean> =>
  sendSms(
    to,
    `Your driver ${driverName} (${vehiclePlate}) is on the way. ETA: ${estimatedTime}. Track in the Manjaro app.`
  );
