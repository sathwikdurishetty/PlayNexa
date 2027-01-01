import crypto from 'node:crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { releaseExpiredHolds } from '../services/booking.service.js';
import { runNotificationReminders } from '../jobs/bookingReminders.job.js';

const router = Router();

const isAuthorizedCronRequest = (authHeader, expectedSecret) => {
  if (!authHeader || typeof authHeader !== 'string' || !expectedSecret) {
    return false;
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const providedHash = crypto.createHash('sha256').update(match[1].trim()).digest();
  const expectedHash = crypto.createHash('sha256').update(expectedSecret).digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
};

router.get(
  '/reminders',
  asyncHandler(async (req, res) => {
    const cronSecret = (process.env.CRON_SECRET ?? env.CRON_SECRET ?? '').trim();
    if (!cronSecret) {
      throw new ApiError(503, 'CRON_SECRET is not configured on this server', {
        code: 'CRON_UNCONFIGURED',
      });
    }

    if (!isAuthorizedCronRequest(req.headers.authorization, cronSecret)) {
      throw ApiError.unauthorized('Invalid or missing cron authorization token', 'CRON_UNAUTHORIZED');
    }

    const releasedHolds = await releaseExpiredHolds();
    const remindersProcessed = await runNotificationReminders();

    return ApiResponse.ok(
      res,
      {
        releasedHolds,
        remindersProcessed,
        executedAt: new Date().toISOString(),
      },
      'Scheduled maintenance completed'
    );
  })
);

export default router;
