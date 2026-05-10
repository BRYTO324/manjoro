import { Request, Response } from 'express';
import * as authService from './auth.service';
import { AuthenticatedRequest } from '@app-types/index';
import { sendSuccess, sendCreated, sendError } from '../../utils/response.util';

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login (email, Google, or Apple)
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               provider:
 *                 type: string
 *                 enum: [email, google, apple]
 *               token:
 *                 type: string
 *                 description: Firebase ID token (for social login)
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Login successful
 *       401:
 *         description: Invalid credentials
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  const { user, tokens } = await authService.loginUser({
    ...req.body,
    ipAddress: req.ip,
    deviceInfo: { userAgent: req.headers['user-agent'] },
  });
  sendSuccess(res, { user, ...tokens }, 'Login successful');
};

/**
 * @swagger
 * /auth/register:
 *   post:
 *     summary: Register a new user (Traveler, Guide, Driver, or Stay Provider)
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [type, profileData]
 *             properties:
 *               type:
 *                 type: string
 *                 enum: [TRAVELER, GUIDE, DRIVER, STAY_PROVIDER]
 *               profileData:
 *                 type: object
 *               documents:
 *                 type: array
 *     responses:
 *       201:
 *         description: Registration successful
 *       409:
 *         description: Email already in use
 */
export const register = async (req: Request, res: Response): Promise<void> => {
  const { user, tokens } = await authService.registerUser(req.body);
  sendCreated(res, { user, ...tokens }, 'Registration successful');
};

/**
 * @swagger
 * /auth/refresh:
 *   post:
 *     summary: Refresh access token
 *     tags: [Authentication]
 */
export const refresh = async (req: Request, res: Response): Promise<void> => {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    sendError(res, 'Refresh token required');
    return;
  }
  const tokens = await authService.refreshTokens(refreshToken);
  sendSuccess(res, tokens, 'Token refreshed');
};

/**
 * @swagger
 * /auth/logout:
 *   post:
 *     summary: Logout and invalidate session
 *     tags: [Authentication]
 *     security:
 *       - bearerAuth: []
 */
export const logout = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { refreshToken } = req.body;
  const accessToken = req.headers.authorization?.split(' ')[1] ?? '';
  await authService.logoutUser(refreshToken, accessToken);
  sendSuccess(res, null, 'Logged out successfully');
};

/**
 * @swagger
 * /auth/reset-password:
 *   post:
 *     summary: Request password reset email
 *     tags: [Authentication]
 */
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  await authService.initiatePasswordReset(req.body.email);
  // Always return success to prevent email enumeration
  sendSuccess(res, null, 'If that email exists, a reset link has been sent');
};

/**
 * @swagger
 * /auth/set-password:
 *   put:
 *     summary: Set new password after reset
 *     tags: [Authentication]
 */
export const setPassword = async (req: Request, res: Response): Promise<void> => {
  const { token, newPassword } = req.body;
  await authService.setNewPassword(token, newPassword);
  sendSuccess(res, null, 'Password updated successfully');
};

/**
 * @swagger
 * /auth/me:
 *   get:
 *     summary: Get current authenticated user profile
 *     tags: [Authentication]
 *     security:
 *       - bearerAuth: []
 */
export const getMe = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { prisma } = await import('../../config/database');
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatarUrl: true,
      role: true,
      status: true,
      emailVerified: true,
      phoneVerified: true,
      createdAt: true,
      guideProfile: {
        select: {
          id: true,
          verificationStatus: true,
          rating: true,
          bio: true,
        },
      },
      driverProfile: {
        select: {
          id: true,
          verificationStatus: true,
          isOnline: true,
          rating: true,
        },
      },
      stayProviderProfile: {
        select: {
          id: true,
          verificationStatus: true,
          propertyName: true,
          rating: true,
        },
      },
      wallet: {
        select: {
          availableBalance: true,
          pendingBalance: true,
          currency: true,
        },
      },
    },
  });
  sendSuccess(res, user, 'Profile retrieved');
};
