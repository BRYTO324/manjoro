import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@app-types/index';
import { sendSuccess, sendCreated, parsePagination } from '@utils/response.util';
import * as staysService from './stays.service';

export const createRoom = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const mediaUrls: string[] = (authReq as any).uploadedFiles?.map((f: any) => f.url) ?? req.body.media ?? [];
    const room = await staysService.createRoom(authReq.user!.id, { ...req.body, mediaUrls: (authReq as any).uploadedFiles?.map((f: any) => f.url) ?? req.body.mediaUrls ?? [] });
    sendCreated(res, room, 'Room created');
  } catch (err) { next(err); }
};

export const updateRoom = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const room = await staysService.updateRoom(req.params.id, authReq.user!.id, req.body);
    sendSuccess(res, room, 'Room updated');
  } catch (err) { next(err); }
};

export const getMyRooms = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { page, limit } = parsePagination(req.query);
    sendSuccess(res, await staysService.getMyRooms(authReq.user!.id, page, limit));
  } catch (err) { next(err); }
};

export const getMyReservations = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { page, limit } = parsePagination(req.query);
    sendSuccess(res, await staysService.getMyReservations(authReq.user!.id, page, limit));
  } catch (err) { next(err); }
};

export const completeReservation = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const result = await staysService.completeReservation(authReq.user!.id, req.params.id);
    sendSuccess(res, result, 'Checkout completed');
  } catch (err) { next(err); }
};
