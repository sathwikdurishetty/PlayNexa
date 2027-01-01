import { OtpToken } from '../models/OtpToken.model.js';
import { ApiError } from '../utils/ApiError.js';
import { generateNumericOtp, sha256, timingSafeHexEqual } from '../utils/crypto.util.js';
import { buildOtpEmailTemplate, sendEmail } from './email.service.js';
import { env } from '../config/env.js';

export const OTP_TTL_MINUTES = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

// In-memory store strictly for automated test assertions when SMTP is not configured
const testOtpObserver = new Map();

export const getLastIssuedOtpForTest = (email, purpose) => {
  if (!env.isTest) return null;
  return testOtpObserver.get(`${email.toLowerCase()}:${purpose}`) || null;
};

export const issueOtp = async ({ user, purpose, enforceCooldown = false }) => {
  const email = user.email.toLowerCase().trim();

  if (enforceCooldown) {
    const latest = await OtpToken.findOne({ email, purpose })
      .sort({ createdAt: -1 })
      .select('createdAt')
      .lean();
    if (latest?.createdAt) {
      const elapsedMs = Date.now() - new Date(latest.createdAt).getTime();
      if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000));
        throw new ApiError(
          429,
          `Please wait ${retryAfterSeconds} seconds before requesting a new verification code.`,
          {
            code: 'OTP_COOLDOWN',
            details: { retryAfterSeconds },
          }
        );
      }
    }
  }

  const code = generateNumericOtp(6);
  const otpHash = sha256(code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  // Invalidate any earlier active OTPs for this email & purpose
  await OtpToken.updateMany(
    { email, purpose, consumedAt: null },
    { $set: { consumedAt: new Date() } }
  );

  await OtpToken.create({
    email,
    userId: user._id,
    purpose,
    otpHash,
    expiresAt,
  });

  if (env.isTest) {
    testOtpObserver.set(`${email}:${purpose}`, code);
  }

  const emailContent = buildOtpEmailTemplate({
    fullName: user.fullName || 'Athlete',
    purpose,
    code,
    ttlMinutes: OTP_TTL_MINUTES,
  });

  const emailResult = await sendEmail({
    to: email,
    subject: emailContent.subject,
    text: emailContent.text,
    html: emailContent.html,
  });

  return {
    expiresAt,
    cooldownSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
    emailStatus: emailResult.status,
  };
};

export const verifyOtp = async ({ email, purpose, code }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const tokenDoc = await OtpToken.findOne({
    email: normalizedEmail,
    purpose,
    consumedAt: null,
  }).sort({ createdAt: -1 });

  if (!tokenDoc) {
    throw ApiError.badRequest('Invalid or expired verification code', null, 'INVALID_OTP');
  }

  if (tokenDoc.expiresAt.getTime() <= Date.now()) {
    tokenDoc.consumedAt = new Date();
    await tokenDoc.save();
    throw ApiError.badRequest(
      'Verification code has expired. Please request a new one.',
      null,
      'OTP_EXPIRED'
    );
  }

  if (tokenDoc.attempts >= tokenDoc.maxAttempts) {
    tokenDoc.consumedAt = new Date();
    await tokenDoc.save();
    throw ApiError.tooManyRequests(
      'Maximum OTP verification attempts exceeded. Request a new code.',
      'OTP_ATTEMPTS_EXCEEDED'
    );
  }

  const submittedHash = sha256(code.trim());
  const isMatch = timingSafeHexEqual(submittedHash, tokenDoc.otpHash);

  if (!isMatch) {
    tokenDoc.attempts += 1;
    const exceeded = tokenDoc.attempts >= tokenDoc.maxAttempts;
    if (exceeded) {
      tokenDoc.consumedAt = new Date();
    }
    await tokenDoc.save();

    if (exceeded) {
      throw ApiError.tooManyRequests(
        'Maximum OTP verification attempts exceeded. Request a new code.',
        'OTP_ATTEMPTS_EXCEEDED'
      );
    }

    throw ApiError.badRequest('Incorrect verification code', null, 'INVALID_OTP');
  }

  tokenDoc.consumedAt = new Date();
  await tokenDoc.save();

  return tokenDoc;
};
