import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '@utils/response.util';
import * as searchService from './search.service';

export const searchExperiences = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const params = {
      q: req.query.q as string,
      category: req.query.category as string,
      priceMin: req.query.priceMin ? Number(req.query.priceMin) : undefined,
      priceMax: req.query.priceMax ? Number(req.query.priceMax) : undefined,
      lat: req.query.lat ? Number(req.query.lat) : undefined,
      lng: req.query.lng ? Number(req.query.lng) : undefined,
      radiusKm: req.query.radius ? Number(req.query.radius) : undefined,
      dateStart: req.query.dateStart as string,
      dateEnd: req.query.dateEnd as string,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
      sortBy: req.query.sortBy as any,
    };
    sendSuccess(res, await searchService.searchExperiences(params));
  } catch (err) { next(err); }
};

export const searchNearbyStays = async (req: Request, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await searchService.searchNearbyStays({
      lat: Number(req.query.lat),
      lng: Number(req.query.lng),
      radiusKm: req.query.radius ? Number(req.query.radius) : undefined,
      checkIn: req.query.checkIn as string,
      checkOut: req.query.checkOut as string,
      minGuests: req.query.guests ? Number(req.query.guests) : undefined,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
    }));
  } catch (err) { next(err); }
};

export const searchNearbyDrivers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    sendSuccess(res, await searchService.searchNearbyDrivers({
      lat: Number(req.query.lat),
      lng: Number(req.query.lng),
      radiusKm: req.query.radius ? Number(req.query.radius) : undefined,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
    }));
  } catch (err) { next(err); }
};
