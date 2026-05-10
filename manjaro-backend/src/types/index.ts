import { Request } from 'express';
import { UserRole, UserStatus } from '@prisma/client';

// ============================================================
// Authenticated Request Extension
// ============================================================

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  firebaseUid?: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  requestId?: string;
}

// ============================================================
// API Response Shapes
// ============================================================

export interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  error?: string;
  errors?: Record<string, string[]>;
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
  sort?: string;
  order?: 'asc' | 'desc';
}

// ============================================================
// Booking Shapes
// ============================================================

export interface BundleBookingPayload {
  tripId: string;
  scheduledDate: string;
  participants: Participant[];
  stays: StaySelection[];
  rides: RideSelection[];
  notes?: string;
}

export interface Participant {
  name: string;
  email?: string;
  phone?: string;
  age?: number;
  requirements?: string;
}

export interface StaySelection {
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
  guestCount: number;
}

export interface RideSelection {
  driverId: string;
  pickupLatitude: number;
  pickupLongitude: number;
  pickupAddress?: string;
  isRoundTrip: boolean;
}

// ============================================================
// Pricing
// ============================================================

export interface PricingResult {
  experiencePrice: number;
  accommodationTotal: number;
  ridesTotal: number;
  subtotal: number;
  platformFee: number;
  totalAmount: number;
  currency: string;
  breakdown: PricingBreakdown[];
}

export interface PricingBreakdown {
  type: 'experience' | 'stay' | 'ride' | 'fee';
  label: string;
  amount: number;
  quantity?: number;
  unitPrice?: number;
}

// ============================================================
// Emergency / Safety
// ============================================================

export interface PanicPayload {
  bookingId?: string;
  location: {
    latitude: number;
    longitude: number;
    address?: string;
  };
  type: 'MEDICAL' | 'SECURITY' | 'ACCIDENT' | 'LOST' | 'OTHER';
}

// ============================================================
// Chat
// ============================================================

export interface MessagePayload {
  recipientId: string;
  text?: string;
  media?: string;
  type?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';
}

// ============================================================
// Socket Events
// ============================================================

export enum SocketEvent {
  // Chat
  JOIN_ROOM = 'join:room',
  LEAVE_ROOM = 'leave:room',
  NEW_MESSAGE = 'message:new',
  MESSAGE_READ = 'message:read',
  TYPING = 'typing',

  // Location
  DRIVER_LOCATION = 'driver:location',
  DRIVER_ONLINE = 'driver:online',
  DRIVER_OFFLINE = 'driver:offline',

  // Notifications
  NOTIFICATION = 'notification:new',

  // Booking
  BOOKING_UPDATE = 'booking:update',
  PANIC_ALERT = 'panic:alert',

  // SOS
  SOS_LOCATION = 'sos:location',
  SOS_RESOLVED = 'sos:resolved',
}

// ============================================================
// Queue Job Types
// ============================================================

export enum QueueName {
  EMAIL = 'email',
  SMS = 'sms',
  ESCROW_RELEASE = 'escrow-release',
  STAY_CHECKOUT = 'stay-checkout',
  OFFER_EXPIRY = 'offer-expiry',
  DISPUTE_MEDIATION = 'dispute-mediation',
  PAYOUT_PROCESS = 'payout-process',
}

export interface EmailJobData {
  to: string;
  templateId?: string;
  subject?: string;
  html?: string;
  dynamicTemplateData?: Record<string, unknown>;
}

export interface SmsJobData {
  to: string;
  message: string;
  isHighPriority?: boolean;
}

export interface EscrowReleaseJobData {
  bookingId: string;
  scheduledAt: Date;
}

export interface StayCheckoutJobData {
  reservationId: string;
  bookingId: string;
}
