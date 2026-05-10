import axios, { AxiosInstance } from 'axios';
import crypto from 'crypto';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

// ============================================================
// Thunes API Client
// Docs: https://api.thunes.com
// ============================================================

const thunesClient: AxiosInstance = axios.create({
  baseURL: env.THUNES_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
  auth: {
    username: env.THUNES_API_KEY,
    password: env.THUNES_API_SECRET,
  },
});

thunesClient.interceptors.response.use(
  (res) => res,
  (error) => {
    logger.error('Thunes API Error', {
      status: error.response?.status,
      data: error.response?.data,
      url: error.config?.url,
    });
    throw error;
  }
);

// ============================================================
// Types
// ============================================================

export interface ThunesPaymentQuote {
  id: string;
  expiration_time: string;
  source: {
    amount: number;
    currency: string;
  };
  destination: {
    amount: number;
    currency: string;
  };
  fee: number;
}

export interface ThunesTransaction {
  id: string;
  status: 'CREATED' | 'SUBMITTED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  reference: string;
  source_amount: number;
  destination_amount: number;
  fee: number;
  created_at: string;
}

export interface PayoutPayload {
  quotationId: string;
  creditParty: {
    msisdn?: string;
    bank_account?: string;
    bank_code?: string;
    first_name: string;
    last_name: string;
  };
  reference: string;
  externalId: string;
}

// ============================================================
// Payment Quotation (Get price before charging)
// ============================================================

export const createPaymentQuotation = async (
  amount: number,
  sourceCurrency: string,
  destinationCurrency: string,
  serviceId: string
): Promise<ThunesPaymentQuote> => {
  const { data } = await thunesClient.post('/v2/money-transfer/quotations', {
    service: { id: serviceId },
    source: { currency: sourceCurrency },
    destination: {
      currency: destinationCurrency,
      amount,
    },
    sender: { id: env.THUNES_WALLET_ID },
  });
  return data;
};

// ============================================================
// Lock Funds (Escrow equivalent — hold in platform wallet)
// ============================================================

export const lockFundsForBooking = async (
  quotationId: string,
  bookingRef: string,
  payerDetails: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  }
): Promise<ThunesTransaction> => {
  const { data } = await thunesClient.post('/v2/money-transfer/transactions', {
    quotation_id: quotationId,
    credit_party_identifier: {
      msisdn: env.THUNES_WALLET_ID, // Platform wallet receives the hold
    },
    sender: {
      first_name: payerDetails.firstName,
      last_name: payerDetails.lastName,
      email: payerDetails.email,
      phone: payerDetails.phone,
    },
    external_id: bookingRef,
    purpose_of_remittance: 'TOUR_BOOKING',
  });

  logger.info('Thunes funds locked', {
    transactionId: data.id,
    bookingRef,
  });

  return data;
};

// ============================================================
// Confirm Transaction (Confirm the lock)
// ============================================================

export const confirmTransaction = async (
  transactionId: string
): Promise<ThunesTransaction> => {
  const { data } = await thunesClient.put(
    `/v2/money-transfer/transactions/${transactionId}/confirm`
  );
  return data;
};

// ============================================================
// Payout to Partner (Release escrow to provider)
// ============================================================

export const initiatePartnerPayout = async (
  payload: PayoutPayload
): Promise<ThunesTransaction> => {
  // Create quotation for payout
  const quotation = await createPaymentQuotation(
    payload.quotationId as unknown as number, // Using quotationId as amount placeholder
    'NGN',
    'NGN',
    'NGN_MOBILE_MONEY'
  );

  const { data } = await thunesClient.post('/v2/money-transfer/transactions', {
    quotation_id: quotation.id,
    credit_party_identifier: {
      msisdn: payload.creditParty.msisdn,
      bank_account: payload.creditParty.bank_account,
      bank_code: payload.creditParty.bank_code,
    },
    sender: {
      first_name: payload.creditParty.first_name,
      last_name: payload.creditParty.last_name,
      id: env.THUNES_WALLET_ID,
    },
    external_id: payload.externalId,
    purpose_of_remittance: 'PARTNER_PAYOUT',
  });

  logger.info('Thunes payout initiated', {
    transactionId: data.id,
    externalId: payload.externalId,
  });

  return data;
};

// ============================================================
// Refund Transaction
// ============================================================

export const initiateRefund = async (
  originalTransactionId: string,
  reason: string
): Promise<ThunesTransaction> => {
  const { data } = await thunesClient.post(
    `/v2/money-transfer/transactions/${originalTransactionId}/refund`,
    { reason }
  );
  logger.info('Thunes refund initiated', { transactionId: originalTransactionId });
  return data;
};

// ============================================================
// Get Transaction Status
// ============================================================

export const getTransactionStatus = async (
  transactionId: string
): Promise<ThunesTransaction> => {
  const { data } = await thunesClient.get(
    `/v2/money-transfer/transactions/${transactionId}`
  );
  return data;
};

// ============================================================
// Webhook Signature Verification
// ============================================================

export const verifyThunesWebhook = (
  payload: string,
  signature: string
): boolean => {
  const expected = crypto
    .createHmac('sha256', env.THUNES_WEBHOOK_SECRET)
    .update(payload)
    .digest('hex');
  return crypto.timingSafeEqual(
    Buffer.from(expected, 'hex'),
    Buffer.from(signature, 'hex')
  );
};

// ─── Namespace export ────────────────────────────────────────────────────────
export const thunesService = {
  createPaymentQuotation,
  lockFundsForBooking,
  confirmTransaction,
  initiatePartnerPayout,
  initiateRefund,
  getTransactionStatus,
  verifyThunesWebhook,
};
