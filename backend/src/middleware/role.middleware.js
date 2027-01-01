import { ApiError } from '../utils/ApiError.js';

export const authorizeRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(ApiError.unauthorized('Authentication required', 'AUTH_REQUIRED'));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      ApiError.forbidden(
        'You do not have sufficient permissions for this resource',
        'INSUFFICIENT_ROLE'
      )
    );
  }

  return next();
};
