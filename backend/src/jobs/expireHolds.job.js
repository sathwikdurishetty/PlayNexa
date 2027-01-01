import { releaseExpiredHolds } from '../services/booking.service.js';
import { logger } from '../utils/logger.js';

let holdTimer = null;

export const startExpireHoldsJob = (intervalMs = 60 * 1000) => {
  if (holdTimer) return holdTimer;
  holdTimer = setInterval(async () => {
    try {
      const released = await releaseExpiredHolds();
      if (released > 0) {
        logger.info('Released expired booking holds', { count: released });
      }
    } catch (error) {
      logger.error('Failed running expireHolds job', { error });
    }
  }, intervalMs);
  holdTimer.unref();
  return holdTimer;
};

export const stopExpireHoldsJob = () => {
  if (holdTimer) {
    clearInterval(holdTimer);
    holdTimer = null;
  }
};
