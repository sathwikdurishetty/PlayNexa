import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

export const signAccessToken = ({ userId, role, sessionId }) =>
  jwt.sign(
    {
      sub: String(userId),
      role,
      sid: String(sessionId),
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );

export const signRefreshToken = ({ userId, sessionId, familyId }) =>
  jwt.sign(
    {
      sub: String(userId),
      sid: String(sessionId),
      fid: String(familyId),
      type: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN }
  );

export const verifyAccessToken = (token) => {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (decoded.type !== 'access') {
      throw ApiError.unauthorized('Invalid access token type', 'INVALID_TOKEN');
    }
    return decoded;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.unauthorized('Invalid or expired access token', 'INVALID_TOKEN');
  }
};

export const verifyRefreshToken = (token) => {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET);
    if (decoded.type !== 'refresh') {
      throw ApiError.unauthorized('Invalid refresh token type', 'INVALID_REFRESH_TOKEN');
    }
    return decoded;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.unauthorized('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }
};
