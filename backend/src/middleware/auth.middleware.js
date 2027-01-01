import { COOKIE_NAMES } from '../config/constants.js';
import { User } from '../models/User.model.js';
import { Session } from '../models/Session.model.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/jwt.util.js';

const extractAccessToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies[COOKIE_NAMES.ACCESS_TOKEN]) {
    return req.cookies[COOKIE_NAMES.ACCESS_TOKEN];
  }
  return null;
};

export const requireAuth = async (req, _res, next) => {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return next(ApiError.unauthorized('Authentication required', 'AUTH_REQUIRED'));
    }

    const decoded = verifyAccessToken(token);

    const [session, user] = await Promise.all([
      Session.findById(decoded.sid).select('isRevoked expiresAt userId'),
      User.findById(decoded.sub),
    ]);

    if (!session || session.isRevoked || session.expiresAt.getTime() <= Date.now()) {
      return next(ApiError.unauthorized('Session is no longer valid', 'SESSION_REVOKED'));
    }

    if (!user || !user.isActive) {
      return next(ApiError.unauthorized('User account is unavailable', 'ACCOUNT_DISABLED'));
    }

    req.user = user;
    req.auth = {
      userId: String(user._id),
      role: user.role,
      sessionId: String(session._id),
    };

    return next();
  } catch (error) {
    return next(error);
  }
};

export const optionalAuth = async (req, _res, next) => {
  const token = extractAccessToken(req);
  if (!token) {
    req.user = null;
    req.auth = null;
    return next();
  }
  return requireAuth(req, _res, next);
};
