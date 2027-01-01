import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { aiLimiter } from '../middleware/rateLimit.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { aiChatSchema } from '../validators/ai.validator.js';
import * as aiController from '../controllers/ai.controller.js';

const router = Router();

router.use(requireAuth, aiLimiter);

router.post(
  '/customer/chat',
  authorizeRoles(ROLES.CUSTOMER, ROLES.SUPER_ADMIN),
  validateRequest(aiChatSchema),
  aiController.customerChat
);

router.get(
  '/recommendations',
  authorizeRoles(ROLES.CUSTOMER, ROLES.SUPER_ADMIN),
  aiController.customerRecommendations
);

router.post(
  '/admin/chat',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validateRequest(aiChatSchema),
  aiController.adminChat
);

export default router;
