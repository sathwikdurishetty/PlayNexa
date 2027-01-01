import crypto from 'node:crypto';
import { User } from '../models/User.model.js';
import { Session } from '../models/Session.model.js';
import { OTP_PURPOSES } from '../models/OtpToken.model.js';
import { ROLES } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import { sha256 } from '../utils/crypto.util.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.util.js';
import { issueOtp, verifyOtp } from './otp.service.js';
import { recordAudit } from './audit.service.js';
import { dispatchNotification } from './notification.service.js';

const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const createSessionTokens = async ({ user, familyId = crypto.randomUUID(), context = {} }) => {
  const sessionId = new User()._id; // Generate valid Mongo ObjectId cleanly
  const refreshToken = signRefreshToken({
    userId: user._id,
    sessionId,
    familyId,
  });

  const accessToken = signAccessToken({
    userId: user._id,
    role: user.role,
    sessionId,
  });

  await Session.create({
    _id: sessionId,
    userId: user._id,
    tokenFamilyId: familyId,
    refreshTokenHash: sha256(refreshToken),
    userAgent: (context.userAgent || '').slice(0, 500),
    ipAddress: context.ipAddress || '',
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });

  return { accessToken, refreshToken, sessionId };
};

export const registerCustomer = async ({ fullName, email, phone, password }, context = {}) => {
  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });

  if (existing) {
    if (existing.isEmailVerified) {
      throw ApiError.conflict('An account with this email already exists', null, 'EMAIL_EXISTS');
    }

    // Re-issue OTP for unverified account without creating duplicate user
    await issueOtp({ user: existing, purpose: OTP_PURPOSES.EMAIL_VERIFY, enforceCooldown: true });
    return {
      user: existing.toJSON(),
      requiresVerification: true,
    };
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    phone: phone ? phone.trim() : null,
    passwordHash,
    role: ROLES.CUSTOMER,
    isEmailVerified: false,
  });

  await issueOtp({ user, purpose: OTP_PURPOSES.EMAIL_VERIFY });
  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: 'customer_registered',
    targetCollection: 'users',
    targetId: user._id,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return {
    user: user.toJSON(),
    requiresVerification: true,
  };
};

export const verifyEmailOtp = async ({ email, otp }, context = {}) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    throw ApiError.badRequest('Invalid verification request', null, 'INVALID_OTP');
  }

  await verifyOtp({
    email: normalizedEmail,
    purpose: OTP_PURPOSES.EMAIL_VERIFY,
    code: otp,
  });

  user.isEmailVerified = true;

  const canDirectLogin =
    user.isActive &&
    [ROLES.CUSTOMER, ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER].includes(user.role);

  if (canDirectLogin) {
    user.lastLoginAt = new Date();
  }
  await user.save();

  await dispatchNotification({
    userId: user._id,
    email: user.email,
    type: 'security',
    channel: 'in_app',
    title: 'Welcome to PlayNexa',
    message: 'Your email has been verified. Explore multi-sport venues and experiences.',
  });

  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: 'email_verified',
    targetCollection: 'users',
    targetId: user._id,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  if (canDirectLogin) {
    const tokens = await createSessionTokens({ user, context });
    return {
      user: user.toJSON(),
      authenticated: true,
      ...tokens,
    };
  }

  return {
    user: user.toJSON(),
    authenticated: false,
    accessToken: null,
    refreshToken: null,
  };
};

export const resendEmailVerificationOtp = async ({ email }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (user && !user.isEmailVerified && user.isActive) {
    await issueOtp({ user, purpose: OTP_PURPOSES.EMAIL_VERIFY, enforceCooldown: true });
  }

  return {
    sent: true,
    message: 'If your account requires verification, a new OTP has been sent.',
  };
};

export const loginUser = async ({ email, password, expectedRole = null }, context = {}) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash +failedLoginAttempts +lockUntil'
  );

  if (!user) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    throw ApiError.tooManyRequests(
      'Account temporarily locked due to repeated failed login attempts. Try again later.',
      'ACCOUNT_LOCKED'
    );
  }

  if (!user.isActive) {
    throw ApiError.forbidden('This account has been deactivated', 'ACCOUNT_DISABLED');
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
    }
    await user.save();

    await recordAudit({
      actorId: user._id,
      actorRole: user.role,
      action: 'login_failed',
      targetCollection: 'users',
      targetId: user._id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (expectedRole) {
    const allowed = Array.isArray(expectedRole) ? expectedRole : [expectedRole];
    if (!allowed.includes(user.role)) {
      await recordAudit({
        actorId: user._id,
        actorRole: user.role,
        action: 'unauthorized_portal_login_attempt',
        targetCollection: 'users',
        targetId: user._id,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        metadata: { expectedRole },
      });
      throw ApiError.forbidden('Access denied for this portal', 'PORTAL_FORBIDDEN');
    }
  }

  if ([ROLES.CUSTOMER, ROLES.FACILITY_OWNER, ROLES.FACILITY_STAFF].includes(user.role) && !user.isEmailVerified) {
    throw ApiError.forbidden(
      'Please verify your email address before logging in',
      'EMAIL_NOT_VERIFIED'
    );
  }

  if (user.role === ROLES.FACILITY_STAFF) {
    if (user.staffApprovalStatus === 'rejected') {
      throw ApiError.forbidden(
        'Your staff registration request was declined by the facility owner.',
        'STAFF_REJECTED'
      );
    }
    const hasAssignedFacilities = Array.isArray(user.assignedFacilityIds) && user.assignedFacilityIds.length > 0;
    if (user.staffApprovalStatus === 'pending' || !hasAssignedFacilities) {
      throw ApiError.forbidden(
        'Your staff account is awaiting approval from your facility owner.',
        'STAFF_PENDING_APPROVAL'
      );
    }
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await createSessionTokens({ user, context });

  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: user.role === ROLES.SUPER_ADMIN ? 'admin_login_success' : 'customer_login_success',
    targetCollection: 'sessions',
    targetId: tokens.sessionId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return {
    user: user.toJSON(),
    ...tokens,
  };
};

export const refreshAuthSession = async ({ rawRefreshToken }, context = {}) => {
  if (!rawRefreshToken) {
    throw ApiError.unauthorized('Refresh token missing', 'REFRESH_MISSING');
  }

  const decoded = verifyRefreshToken(rawRefreshToken);
  const tokenHash = sha256(rawRefreshToken);
  const existingSession = await Session.findOne({ refreshTokenHash: tokenHash });

  // Refresh token reuse or unknown session -> revoke entire token family immediately
  if (!existingSession || existingSession.isRevoked) {
    const familyId = existingSession?.tokenFamilyId || decoded.fid;
    if (familyId) {
      await Session.updateMany(
        { tokenFamilyId: familyId, isRevoked: false },
        {
          $set: {
            isRevoked: true,
            revokedAt: new Date(),
            revokedReason: 'refresh_token_reuse_detected',
          },
        }
      );

      await recordAudit({
        actorId: decoded.sub,
        action: 'refresh_token_reuse_revocation',
        targetCollection: 'sessions',
        targetId: familyId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
    }
    throw ApiError.unauthorized('Session expired or compromised. Please sign in again.', 'SESSION_REVOKED');
  }

  if (existingSession.expiresAt.getTime() <= Date.now()) {
    existingSession.isRevoked = true;
    existingSession.revokedAt = new Date();
    existingSession.revokedReason = 'expired';
    await existingSession.save();
    throw ApiError.unauthorized('Session expired. Please sign in again.', 'SESSION_EXPIRED');
  }

  const user = await User.findById(existingSession.userId);
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('User account is inactive', 'ACCOUNT_DISABLED');
  }

  if (
    user.role === ROLES.FACILITY_STAFF &&
    (user.staffApprovalStatus === 'pending' ||
      user.staffApprovalStatus === 'rejected' ||
      !Array.isArray(user.assignedFacilityIds) ||
      user.assignedFacilityIds.length === 0)
  ) {
    throw ApiError.forbidden('Staff account requires facility owner approval', 'STAFF_PENDING_APPROVAL');
  }

  existingSession.isRevoked = true;
  existingSession.revokedAt = new Date();
  existingSession.revokedReason = 'rotated';
  await existingSession.save();

  const tokens = await createSessionTokens({
    user,
    familyId: existingSession.tokenFamilyId,
    context,
  });

  return {
    user: user.toJSON(),
    ...tokens,
  };
};

export const logoutSession = async ({ sessionId, rawRefreshToken, userId }, context = {}) => {
  if (sessionId) {
    await Session.updateOne(
      { _id: sessionId, isRevoked: false },
      { $set: { isRevoked: true, revokedAt: new Date(), revokedReason: 'logout' } }
    );
  } else if (rawRefreshToken) {
    await Session.updateOne(
      { refreshTokenHash: sha256(rawRefreshToken), isRevoked: false },
      { $set: { isRevoked: true, revokedAt: new Date(), revokedReason: 'logout' } }
    );
  }

  if (userId) {
    await recordAudit({
      actorId: userId,
      action: 'logout',
      targetCollection: 'sessions',
      targetId: sessionId || null,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }
};

export const logoutAllSessions = async ({ userId }, context = {}) => {
  await Session.updateMany(
    { userId, isRevoked: false },
    { $set: { isRevoked: true, revokedAt: new Date(), revokedReason: 'logout_all' } }
  );

  await recordAudit({
    actorId: userId,
    action: 'logout_all_sessions',
    targetCollection: 'users',
    targetId: userId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
};

export const requestPasswordReset = async ({ email }, context = {}) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail, isActive: true });

  if (user) {
    await issueOtp({ user, purpose: OTP_PURPOSES.PASSWORD_RESET, enforceCooldown: true });
    await recordAudit({
      actorId: user._id,
      actorRole: user.role,
      action: 'password_reset_requested',
      targetCollection: 'users',
      targetId: user._id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }

  return {
    sent: true,
    message: 'If an account with that email exists, a password reset code has been sent.',
  };
};

export const resetPasswordWithOtp = async ({ email, otp, newPassword }, context = {}) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail, isActive: true });

  if (!user) {
    throw ApiError.badRequest('Invalid password reset request', null, 'INVALID_OTP');
  }

  await verifyOtp({
    email: normalizedEmail,
    purpose: OTP_PURPOSES.PASSWORD_RESET,
    code: otp,
  });

  user.passwordHash = await User.hashPassword(newPassword);
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  // Revoke all active sessions after password change
  await Session.updateMany(
    { userId: user._id, isRevoked: false },
    { $set: { isRevoked: true, revokedAt: new Date(), revokedReason: 'password_reset' } }
  );

  await dispatchNotification({
    userId: user._id,
    email: user.email,
    type: 'security',
    channel: 'both',
    title: 'PlayNexa Password Changed',
    message: 'Your PlayNexa password was reset successfully. All prior sessions have been signed out.',
  });

  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: 'password_reset_completed',
    targetCollection: 'users',
    targetId: user._id,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return { reset: true };
};

export const listUserSessions = async (userId) =>
  Session.find({ userId, isRevoked: false, expiresAt: { $gt: new Date() } })
    .select('userAgent ipAddress createdAt expiresAt')
    .sort({ createdAt: -1 });
