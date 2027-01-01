import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { staffDecisionSchema } from '../validators/auth.validator.js';
import { verifyCheckInSchema } from '../validators/phase8.validator.js';
import * as ownerController from '../controllers/owner.controller.js';

const router = Router();

router.use(
  requireAuth,
  authorizeRoles(ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER, ROLES.FACILITY_STAFF, ROLES.SUPER_ADMIN)
);

router.get('/overview', ownerController.getOverview);
router.patch('/facilities/:facilityId', ownerController.updateFacility);
router.post('/facilities/:facilityId/courts', ownerController.addCourt);
router.patch('/courts/:resourceId', ownerController.updateCourt);
router.post('/bookings/:bookingId/cancel', ownerController.cancelBooking);
router.post('/checkins/verify', validateRequest(verifyCheckInSchema), ownerController.verifyCheckIn);
router.get(
  '/staff',
  authorizeRoles(ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER, ROLES.SUPER_ADMIN),
  ownerController.listStaff
);
router.post(
  '/staff',
  authorizeRoles(ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER, ROLES.SUPER_ADMIN),
  ownerController.addStaff
);
router.patch(
  '/staff/:staffId/decision',
  authorizeRoles(ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER, ROLES.SUPER_ADMIN),
  validateRequest(staffDecisionSchema),
  ownerController.decideStaff
);

export default router;
