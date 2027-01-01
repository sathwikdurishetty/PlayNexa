import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import {
  createBookingOrderSchema,
  refundSchema,
  verifyCashfreePaymentSchema,
} from '../validators/payment.validator.js';
import * as paymentController from '../controllers/payment.controller.js';

const router = Router();

// Public Cashfree webhook verified strictly via HMAC-SHA256 signature over timestamp + rawBody
router.post('/webhook', paymentController.cashfreeWebhook);

router.use(requireAuth);

router.get('/my', paymentController.getMyPayments);
router.post(
  '/cashfree/order',
  validateRequest(createBookingOrderSchema),
  paymentController.createCashfreeOrder
);
router.post(
  '/cashfree/verify',
  validateRequest(verifyCashfreePaymentSchema),
  paymentController.verifyCashfreePayment
);

router.get('/admin/all', authorizeRoles(ROLES.SUPER_ADMIN), paymentController.getAllPaymentsAdmin);
router.post(
  '/:id/refund',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validateRequest(refundSchema),
  paymentController.refundPayment
);

export default router;
