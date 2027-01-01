import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import * as qrController from '../controllers/qr.controller.js';

const router = Router();
router.use(requireAuth);
router.get(
  '/booking/:bookingId',
  validateRequest({
    params: z.object({ bookingId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid bookingId') }),
  }),
  qrController.getBookingQr
);
export default router;
