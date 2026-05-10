import { Response, NextFunction } from 'express';
import { UserRole } from '@prisma/client';
import { AuthenticatedRequest } from '@app-types/index';
import { sendForbidden, sendUnauthorized } from '../utils/response.util';

// ============================================================
// Role-Based Access Control
// ============================================================

export const authorize = (...allowedRoles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendUnauthorized(res);
      return;
    }

    if (!allowedRoles.includes(req.user.role as UserRole)) {
      sendForbidden(
        res,
        `Access denied. Required role(s): ${allowedRoles.join(', ')}`
      );
      return;
    }

    next();
  };
};

// Shorthand role guards
export const isAdmin = authorize(UserRole.ADMIN, UserRole.SUPER_ADMIN);
export const isSuperAdmin = authorize(UserRole.SUPER_ADMIN);
export const isGuide = authorize(UserRole.GUIDE, UserRole.ADMIN, UserRole.SUPER_ADMIN);
export const isDriver = authorize(UserRole.DRIVER, UserRole.ADMIN, UserRole.SUPER_ADMIN);
export const isStayProvider = authorize(UserRole.STAY_PROVIDER, UserRole.ADMIN, UserRole.SUPER_ADMIN);
export const isTraveler = authorize(UserRole.TRAVELER, UserRole.ADMIN, UserRole.SUPER_ADMIN);
export const isPartner = authorize(
  UserRole.GUIDE,
  UserRole.DRIVER,
  UserRole.STAY_PROVIDER,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN
);

// Check that the requesting user is accessing their own resource (or is an admin)
export const isSelfOrAdmin = (userIdParam = 'id') => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendUnauthorized(res);
      return;
    }

    const paramId = req.params[userIdParam];
    const isOwner = req.user.id === paramId;
    const isAdminUser = [UserRole.ADMIN, UserRole.SUPER_ADMIN].includes(
      req.user.role as UserRole
    );

    if (!isOwner && !isAdminUser) {
      sendForbidden(res, 'You can only access your own resources');
      return;
    }

    next();
  };
};

// Requires verified partner status
export const requireVerifiedPartner = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    sendUnauthorized(res);
    return;
  }

  const { prisma } = await import('../config/database');
  const user = req.user;

  let verificationStatus: string | undefined;

  switch (user.role) {
    case UserRole.GUIDE: {
      const g = await prisma.guideProfile.findUnique({
        where: { userId: user.id },
        select: { verificationStatus: true },
      });
      verificationStatus = g?.verificationStatus;
      break;
    }
    case UserRole.DRIVER: {
      const d = await prisma.driverProfile.findUnique({
        where: { userId: user.id },
        select: { verificationStatus: true },
      });
      verificationStatus = d?.verificationStatus;
      break;
    }
    case UserRole.STAY_PROVIDER: {
      const s = await prisma.stayProviderProfile.findUnique({
        where: { userId: user.id },
        select: { verificationStatus: true },
      });
      verificationStatus = s?.verificationStatus;
      break;
    }
    default:
      next();
      return;
  }

  if (verificationStatus !== 'VERIFIED') {
    sendForbidden(
      res,
      'Your profile must be verified before you can perform this action'
    );
    return;
  }

  next();
};
