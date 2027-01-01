import { Router } from 'express';
import { requireAuth, optionalAuth } from '../middleware/auth.middleware.js';
import { authLimiter, otpLimiter, refreshLimiter } from '../middleware/rateLimit.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import {
  emailOnlySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyOtpSchema,
} from '../validators/auth.validator.js';
import * as authController from '../controllers/auth.controller.js';

const router = Router();

router.post('/register', authLimiter, validateRequest(registerSchema), authController.register);
router.post('/verify-otp', otpLimiter, validateRequest(verifyOtpSchema), authController.verifyEmail);
router.post('/resend-otp', otpLimiter, validateRequest(emailOnlySchema), authController.resendOtp);
router.post('/login', authLimiter, validateRequest(loginSchema), authController.loginCustomer);
router.post('/partner/login', authLimiter, validateRequest(loginSchema), authController.loginPartner);
router.post('/admin/login', authLimiter, validateRequest(loginSchema), authController.loginAdmin);
router.get('/session', optionalAuth, authController.getSessionState);
router.post('/refresh', refreshLimiter, authController.refresh);
router.post('/logout', optionalAuth, authController.logout);
router.post('/logout-all', requireAuth, authController.logoutAll);
router.post(
  '/forgot-password',
  otpLimiter,
  validateRequest(emailOnlySchema),
  authController.forgotPassword
);
router.post(
  '/reset-password',
  otpLimiter,
  validateRequest(resetPasswordSchema),
  authController.resetPassword
);
router.get('/sessions', requireAuth, authController.getSessions);

export default router;
