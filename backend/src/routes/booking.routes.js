import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import {
  bookingIdParamSchema,
  cancelBookingSchema,
  quoteOrCreateBookingSchema,
} from '../validators/booking.validator.js';
import * as bookingController from '../controllers/booking.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/admin/all', authorizeRoles(ROLES.SUPER_ADMIN), bookingController.listAdminBookings);

router.post('/quote', validateRequest(quoteOrCreateBookingSchema), bookingController.getQuote);
router.post('/', validateRequest(quoteOrCreateBookingSchema), bookingController.createBooking);
router.get('/my', bookingController.getMyBookings);
router.get('/:id', validateRequest(bookingIdParamSchema), bookingController.getBooking);
router.post('/:id/cancel', validateRequest(cancelBookingSchema), bookingController.cancelBooking);
router.post(
  '/:id/resend-confirmation',
  validateRequest(bookingIdParamSchema),
  bookingController.resendConfirmationEmail
);

export default router;
