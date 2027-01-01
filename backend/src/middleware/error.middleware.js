import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

export const notFoundHandler = (req, _res, next) => {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));
};

export const globalErrorHandler = (err, req, res, _next) => {
  let error = err;

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    error = ApiError.badRequest('Validation failed', details, 'VALIDATION_ERROR');
  } else if (err?.name === 'ValidationError' && err?.errors) {
    const details = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
    error = ApiError.badRequest('Database validation failed', details, 'DB_VALIDATION_ERROR');
  } else if (err?.name === 'CastError') {
    error = ApiError.badRequest(`Invalid ${err.path || 'identifier'} format`, null, 'INVALID_ID');
  } else if (err?.code === 11000) {
    const duplicateFields = err.keyPattern ? Object.keys(err.keyPattern) : ['field'];
    error = ApiError.conflict(
      `Duplicate value for ${duplicateFields.join(', ')}`,
      { fields: duplicateFields },
      'DUPLICATE_RESOURCE'
    );
  } else if (err?.type === 'entity.parse.failed') {
    error = ApiError.badRequest('Malformed JSON request body', null, 'INVALID_JSON');
  } else if (!(err instanceof ApiError)) {
    error = new ApiError(err?.statusCode || 500, err?.message || 'Internal server error', {
      code: 'INTERNAL_ERROR',
      isOperational: false,
    });
  }

  const statusCode = error.statusCode || 500;
  const isServerError = statusCode >= 500;

  if (isServerError) {
    logger.error('Unhandled server error', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode,
      error: err,
    });
  }

  const responseBody = {
    success: false,
    statusCode,
    code: error.code || 'API_ERROR',
    message: env.isProduction && isServerError ? 'Internal server error' : error.message,
    data: null,
    ...(error.details ? { details: error.details } : {}),
    ...(req.requestId ? { requestId: req.requestId } : {}),
    ...(!env.isProduction && isServerError && err?.stack ? { stack: err.stack } : {}),
  };

  return res.status(statusCode).json(responseBody);
};
