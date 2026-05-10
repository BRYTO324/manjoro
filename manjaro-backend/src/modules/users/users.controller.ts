import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@app-types/index';
import { sendSuccess, parsePagination } from '@utils/response.util';
import * as usersService from './users.service';

export const getProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    sendSuccess(res, await usersService.getProfile(authReq.user!.id));
  } catch (err) { next(err); }
};

export const updateProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    sendSuccess(res, await usersService.updateProfile(authReq.user!.id, req.body), 'Profile updated');
  } catch (err) { next(err); }
};

export const updateAvatar = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    if (!req.file) { res.status(400).json({ success: false, message: 'No file uploaded' }); return; }
    sendSuccess(
      res,
      await usersService.updateAvatar(authReq.user!.id, null, req.file.buffer, req.file.mimetype),
      'Avatar updated',
    );
  } catch (err) { next(err); }
};

export const getKycStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await usersService.getKycStatus((req as AuthenticatedRequest).user!.id));
  } catch (err) { next(err); }
};

export const getWallet = async (req: Request, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await usersService.getWallet((req as AuthenticatedRequest).user!.id));
  } catch (err) { next(err); }
};

export const getTransactions = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit } = parsePagination(req.query);
    sendSuccess(res, await usersService.getTransactions((req as AuthenticatedRequest).user!.id, page, limit));
  } catch (err) { next(err); }
};

export const getNotifications = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit } = parsePagination(req.query);
    sendSuccess(res, await usersService.getNotifications((req as AuthenticatedRequest).user!.id, page, limit));
  } catch (err) { next(err); }
};

export const markNotificationsRead = async (req: Request, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await usersService.markAllNotificationsRead((req as AuthenticatedRequest).user!.id));
  } catch (err) { next(err); }
};

export const createTicket = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { prisma } = await import('@config/database');
    const ticket = await prisma.supportTicket.create({
      data: {
        userId: authReq.user!.id,
        subject: req.body.subject,
        description: req.body.description,
        priority: req.body.priority ?? 'MEDIUM',
      },
    });
    res.status(201).json({ success: true, data: ticket, message: 'Ticket created' });
  } catch (err) { next(err); }
};

export const listMyTickets = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { prisma } = await import('@config/database');
    const tickets = await prisma.supportTicket.findMany({
      where: { userId: authReq.user!.id },
      orderBy: { createdAt: 'desc' },
    });
    sendSuccess(res, { tickets, total: tickets.length });
  } catch (err) { next(err); }
};
