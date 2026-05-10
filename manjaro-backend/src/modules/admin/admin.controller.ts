import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@app-types/index';
import { sendSuccess, sendCreated, parsePagination } from '@utils/response.util';
import * as adminService from './admin.service';

// ─── Dashboard ────────────────────────────────────────────────────────────────

export const getDashboard = async (req: Request, res: Response, next: NextFunction) => {
  try { sendSuccess(res, await adminService.getDashboardStats()); } catch (err) { next(err); }
};

// ─── Staff ────────────────────────────────────────────────────────────────────

export const addStaff = async (req: Request, res: Response, next: NextFunction) => {
  try { sendCreated(res, await adminService.addStaff(req.body), 'Staff member created'); } catch (err) { next(err); }
};

export const editStaff = async (req: Request, res: Response, next: NextFunction) => {
  try { sendSuccess(res, await adminService.editStaff(req.params.id, req.body), 'Staff updated'); } catch (err) { next(err); }
};

export const deleteStaff = async (req: Request, res: Response, next: NextFunction) => {
  try { sendSuccess(res, await adminService.deleteStaff(req.params.id), 'Staff access revoked'); } catch (err) { next(err); }
};

// ─── Users ────────────────────────────────────────────────────────────────────

export const listUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit } = parsePagination(req.query);
    sendSuccess(res, await adminService.listUsers({ ...req.query as any, page, limit }));
  } catch (err) { next(err); }
};

export const exportUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const csv = await adminService.exportUsers(req.query);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="users.csv"');
    res.send(csv);
  } catch (err) { next(err); }
};

export const actOnUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const result = await adminService.actOnUser(authReq.user!.id, req.params.id, req.body.action, req.body.reason, req.body.fingerprint);
    sendSuccess(res, result, `User ${req.body.action}d`);
  } catch (err) { next(err); }
};

// ─── KYC ─────────────────────────────────────────────────────────────────────

export const approveKyc = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { entity, id } = req.params;
    const result = await adminService.approveKyc(authReq.user!.id, entity as any, id, req.body.step, req.body.status, req.body.rejectionReason);
    sendSuccess(res, result, 'KYC status updated');
  } catch (err) { next(err); }
};

// ─── Listings ─────────────────────────────────────────────────────────────────

export const toggleListing = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await adminService.toggleListingVisibility(req.params.id, req.query.type as any ?? 'experience', req.body.visibility);
    sendSuccess(res, result, 'Listing updated');
  } catch (err) { next(err); }
};

// ─── Fund Requests ────────────────────────────────────────────────────────────

export const actOnFundRequest = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const result = await adminService.actOnFundRequest(authReq.user!.id, req.params.id, req.body.status, req.body.amount);
    sendSuccess(res, result, 'Fund request processed');
  } catch (err) { next(err); }
};

// ─── Dispute ─────────────────────────────────────────────────────────────────

export const getDisputeEvidence = async (req: Request, res: Response, next: NextFunction) => {
  try { sendSuccess(res, await adminService.getDisputeEvidence(req.params.id)); } catch (err) { next(err); }
};

export const resolveDispute = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const result = await adminService.resolveDispute(authReq.user!.id, req.params.id, req.body.resolution, req.body.notes);
    sendSuccess(res, result, 'Dispute resolved');
  } catch (err) { next(err); }
};

// ─── Broadcast ────────────────────────────────────────────────────────────────

export const broadcastMessage = async (req: Request, res: Response, next: NextFunction) => {
  try { sendSuccess(res, await adminService.broadcastMessage(req.body), 'Broadcast sent'); } catch (err) { next(err); }
};

// ─── Payment Settings ─────────────────────────────────────────────────────────

export const updateFeeSettings = async (req: Request, res: Response, next: NextFunction) => {
  try { sendSuccess(res, await adminService.updateFeeSettings(req.body), 'Settings updated'); } catch (err) { next(err); }
};

// ─── Tickets ─────────────────────────────────────────────────────────────────

export const listTickets = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit } = parsePagination(req.query);
    sendSuccess(res, await adminService.listTickets(req.query.status as string, page, limit));
  } catch (err) { next(err); }
};

export const resolveTicket = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    sendSuccess(res, await adminService.resolveTicket(authReq.user!.id, req.params.id), 'Ticket resolved');
  } catch (err) { next(err); }
};

// ─── 2FA OTP Verify ──────────────────────────────────────────────────────────

export const verifyOtp = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId, code } = req.body;
    const stored = await (await import('@config/redis')).redisClient.get(`admin:otp:${userId}`);
    if (!stored || stored !== code) {
      res.status(401).json({ success: false, message: 'Invalid or expired OTP' });
      return;
    }
    await (await import('@config/redis')).redisClient.del(`admin:otp:${userId}`);
    sendSuccess(res, { verified: true }, 'OTP verified');
  } catch (err) { next(err); }
};
