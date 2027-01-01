import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { authLimiter } from '../middleware/rateLimit.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { registerSchema, staffRegisterSchema } from '../validators/auth.validator.js';
import * as ownerController from '../controllers/owner.controller.js';

const router = Router();

router.post('/register', authLimiter, validateRequest(registerSchema), ownerController.registerPartner);
router.post('/staff/register', authLimiter, validateRequest(staffRegisterSchema), ownerController.registerStaff);

router.post(
  '/facilities',
  requireAuth,
  authorizeRoles(ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER, ROLES.SUPER_ADMIN),
  ownerController.submitFacility
);

router.post(
  '/facilities/claim',
  requireAuth,
  authorizeRoles(ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER, ROLES.SUPER_ADMIN),
  ownerController.submitFacility
);

export default router;
