import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { verifyCheckInSchema } from '../validators/phase8.validator.js';
import * as checkinController from '../controllers/checkin.controller.js';

const router = Router();
router.use(requireAuth, authorizeRoles(ROLES.SUPER_ADMIN));

router.post('/verify', validateRequest(verifyCheckInSchema), checkinController.verifyCheckIn);
router.get('/', checkinController.getCheckIns);
export default router;
