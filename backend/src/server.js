import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { logger } from './utils/logger.js';
import { createApp } from './app.js';
import { startExpireHoldsJob, stopExpireHoldsJob } from './jobs/expireHolds.job.js';
import {
  startBookingRemindersJob,
  stopBookingRemindersJob,
} from './jobs/bookingReminders.job.js';

const startServer = async () => {
  try {
    await connectDatabase({ requireUri: true });
    startExpireHoldsJob();
    startBookingRemindersJob();

    const app = createApp();
    const server = app.listen(env.PORT, () => {
      logger.info(`${env.APP_NAME} server running`, {
        port: env.PORT,
        environment: env.NODE_ENV,
        url: `http://localhost:${env.PORT}`,
      });
    });

    const shutdown = async (signal) => {
      logger.info(`Received ${signal}. Shutting down gracefully...`);
      stopExpireHoldsJob();
      stopBookingRemindersJob();
      server.close(async () => {
        await disconnectDatabase();
        process.exit(0);
      });

      setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 10000).unref();
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
};

startServer();
