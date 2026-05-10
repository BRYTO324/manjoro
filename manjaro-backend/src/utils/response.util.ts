import { Response } from 'express';
import { ApiResponse, PaginationMeta } from '@app-types/index';

export const sendSuccess = <T>(
  res: Response,
  data: T,
  message = 'Success',
  statusCode = 200,
  meta?: PaginationMeta
): Response => {
  const response: ApiResponse<T> = {
    success: true,
    message,
    data,
    ...(meta && { meta }),
  };
  return res.status(statusCode).json(response);
};

export const sendCreated = <T>(
  res: Response,
  data: T,
  message = 'Resource created successfully'
): Response => sendSuccess(res, data, message, 201);

export const sendError = (
  res: Response,
  message: string,
  statusCode = 400,
  errors?: Record<string, string[]>
): Response => {
  const response: ApiResponse = {
    success: false,
    message,
    ...(errors && { errors }),
  };
  return res.status(statusCode).json(response);
};

export const sendUnauthorized = (
  res: Response,
  message = 'Unauthorized'
): Response => sendError(res, message, 401);

export const sendForbidden = (
  res: Response,
  message = 'Forbidden: Insufficient permissions'
): Response => sendError(res, message, 403);

export const sendNotFound = (
  res: Response,
  resource = 'Resource'
): Response => sendError(res, `${resource} not found`, 404);

export const sendConflict = (
  res: Response,
  message: string
): Response => sendError(res, message, 409);

export const sendServerError = (
  res: Response,
  message = 'Internal server error'
): Response => sendError(res, message, 500);

export const buildPaginationMeta = (
  total: number,
  page: number,
  limit: number
): PaginationMeta => {
  const totalPages = Math.ceil(total / limit);
  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
};

export const parsePagination = (
  query: Record<string, unknown>
): { page: number; limit: number; skip: number } => {
  const page = Math.max(1, parseInt(String(query.page ?? '1'), 10));
  const limit = Math.min(100, Math.max(1, parseInt(String(query.limit ?? '20'), 10)));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};
