import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@app-types/index';
import { sendSuccess, sendCreated, parsePagination } from '@utils/response.util';
import * as guidesService from './guides.service';

export const createExperience = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const mediaUrls: string[] = (authReq as any).uploadedFiles?.map((f: any) => f.url) ?? req.body.media ?? [];
    const experience = await guidesService.createExperience(authReq.user!.id, {
      ...req.body,
      media: mediaUrls,
    });
    sendCreated(res, experience, 'Experience created successfully');
  } catch (err) {
    next(err);
  }
};

export const updateExperience = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const mediaUrls: string[] | undefined = (authReq as any).uploadedFiles?.map((f: any) => f.url);
    const experience = await guidesService.updateExperience(req.params.id, authReq.user!.id, {
      ...req.body,
      ...(mediaUrls ? { media: mediaUrls } : {}),
    });
    sendSuccess(res, experience, 'Experience updated');
  } catch (err) {
    next(err);
  }
};

export const deleteExperience = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    await guidesService.deleteExperience(req.params.id, authReq.user!.id);
    sendSuccess(res, null, 'Experience removed');
  } catch (err) {
    next(err);
  }
};

export const getMyExperiences = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { page, limit } = parsePagination(req.query);
    const result = await guidesService.getMyExperiences(authReq.user!.id, page, limit);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

export const respondToPrivateRequest = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { requestId, price, details } = req.body;
    const result = await guidesService.respondToPrivateRequest(authReq.user!.id, requestId, price, details);
    sendSuccess(res, result, 'Offer sent to traveler');
  } catch (err) {
    next(err);
  }
};

export const getBookingParticipants = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const result = await guidesService.getBookingParticipants(authReq.user!.id, req.query.bookingId as string);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

export const createLogisticsRequest = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { bookingId, type, amount, reason } = req.body;
    const result = await guidesService.createLogisticsRequest(authReq.user!.id, bookingId, type, amount, reason);
    sendCreated(res, result, 'Logistics request submitted');
  } catch (err) {
    next(err);
  }
};

export const broadcastToParticipants = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { bookingId, message } = req.body;
    const result = await guidesService.broadcastToParticipants(authReq.user!.id, bookingId, message);
    sendSuccess(res, result, 'Broadcast sent');
  } catch (err) {
    next(err);
  }
};
