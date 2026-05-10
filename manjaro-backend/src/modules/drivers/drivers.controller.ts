import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@app-types/index';
import { sendSuccess, parsePagination } from '@utils/response.util';
import * as driversService from './drivers.service';

export const setVisibility = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { isOnline, currentLocation } = req.body;
    const result = await driversService.setDriverVisibility(authReq.user!.id, isOnline, currentLocation);
    sendSuccess(res, result, `You are now ${isOnline ? 'online' : 'offline'}`);
  } catch (err) {
    next(err);
  }
};

export const acceptRide = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const result = await driversService.acceptRide(authReq.user!.id, req.params.id);
    sendSuccess(res, result, 'Ride accepted');
  } catch (err) {
    next(err);
  }
};

export const transferRide = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { targetDriverId } = req.body;
    const result = await driversService.transferRide(authReq.user!.id, req.params.id, targetDriverId);
    sendSuccess(res, result, 'Ride transferred');
  } catch (err) {
    next(err);
  }
};

export const updateRideStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { status, gpsCoords } = req.body;
    const result = await driversService.updateRideStatus(authReq.user!.id, req.body.rideId ?? req.params.id, status, gpsCoords);
    sendSuccess(res, result, `Ride marked as ${status}`);
  } catch (err) {
    next(err);
  }
};

export const getMyRides = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const { page, limit } = parsePagination(req.query);
    const result = await driversService.getMyRides(authReq.user!.id, req.query.status as string, page, limit);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};
