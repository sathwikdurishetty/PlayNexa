import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { corsOptionsDelegate } from './config/cors.js';
import { requestIdMiddleware } from './middleware/requestId.middleware.js';
import { sanitizeMiddleware } from './middleware/sanitize.middleware.js';
import { generalApiLimiter } from './middleware/rateLimit.middleware.js';
import { notFoundHandler, globalErrorHandler } from './middleware/error.middleware.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import categoryRoutes from './routes/category.routes.js';
import facilityRoutes from './routes/facility.routes.js';
import activityRoutes from './routes/activity.routes.js';
import resourceRoutes from './routes/resource.routes.js';
import reviewRoutes from './routes/review.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import bookingRoutes from './routes/booking.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import membershipRoutes from './routes/membership.routes.js';
import qrRoutes from './routes/qr.routes.js';
import checkinRoutes from './routes/checkin.routes.js';
import aiRoutes from './routes/ai.routes.js';
import adminRoutes from './routes/admin.routes.js';
import discoveryRoutes from './routes/discovery.routes.js';
import partnerRoutes from './routes/partner.routes.js';
import ownerRoutes from './routes/owner.routes.js';
import cronRoutes from './routes/cron.routes.js';
import {
  registerBookingConfirmedHook,
  registerMembershipPaidHook,
} from './services/payment.service.js';
import { issueQrCredentialForBooking } from './services/qr.service.js';
import { activateMembershipFromPayment } from './services/membership.service.js';

registerBookingConfirmedHook(issueQrCredentialForBooking);
registerMembershipPaidHook(activateMembershipFromPayment);

export const createApp = () => {
  const app = express();

  // Trust proxy for accurate rate-limiting IP & secure cookies behind reverse proxies
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(requestIdMiddleware);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: [
            "'self'",
            'https://sdk.cashfree.com',
            'https://payments-test.cashfree.com',
            'https://payments.cashfree.com',
            'https://maps.googleapis.com',
          ],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'https:', 'https://maps.gstatic.com', 'https://maps.googleapis.com'],
          connectSrc: [
            "'self'",
            'https://sandbox.cashfree.com',
            'https://api.cashfree.com',
            'https://sdk.cashfree.com',
            'https://payments-test.cashfree.com',
            'https://payments.cashfree.com',
            'https://maps.googleapis.com',
          ],
          frameSrc: [
            "'self'",
            'https://sandbox.cashfree.com',
            'https://api.cashfree.com',
            'https://sdk.cashfree.com',
            'https://payments-test.cashfree.com',
            'https://payments.cashfree.com',
          ],
          formAction: [
            "'self'",
            'https://sandbox.cashfree.com',
            'https://api.cashfree.com',
            'https://payments-test.cashfree.com',
            'https://payments.cashfree.com',
          ],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          upgradeInsecureRequests: env.isProduction ? [] : null,
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(cors(corsOptionsDelegate));
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(sanitizeMiddleware);

  // API rate limiting & mounted routes
  app.use('/api', generalApiLimiter);
  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/facilities', facilityRoutes);
  app.use('/api/activities', activityRoutes);
  app.use('/api/resources', resourceRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/memberships', membershipRoutes);
  app.use('/api/qr', qrRoutes);
  app.use('/api/checkins', checkinRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/discovery', discoveryRoutes);
  app.use('/api/partner', partnerRoutes);
  app.use('/api/owner', ownerRoutes);
  app.use('/api/cron', cronRoutes);

  // Serve built React SPA when present, otherwise fall back to legacy frontend
  const clientDistDir = path.join(env.projectRoot, 'client', 'dist');
  const legacyFrontendDir = path.join(env.projectRoot, 'frontend');
  const useClientDist = fs.existsSync(path.join(clientDistDir, 'index.html'));
  const staticFrontendDir = useClientDist ? clientDistDir : legacyFrontendDir;

  app.use(
    express.static(staticFrontendDir, {
      extensions: ['html'],
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store');
        }
      },
    })
  );

  // Return JSON 404 for unknown API paths; serve SPA shell for client GET routes
  app.use('/api', notFoundHandler);
  if (useClientDist) {
    app.get('*', (req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) {
        return next();
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }
  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
};
