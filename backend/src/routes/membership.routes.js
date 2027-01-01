import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import {
  createMembershipPlanSchema,
  purchaseMembershipOrderSchema,
  updateMembershipPlanSchema,
  verifyMembershipPaymentSchema,
} from '../validators/phase8.validator.js';
import * as membershipController from '../controllers/membership.controller.js';

const router = Router();

router.get('/plans', membershipController.listPlans);

router.use(requireAuth);

router.get('/my', membershipController.getMyMemberships);
router.post(
  '/purchase/order',
  validateRequest(purchaseMembershipOrderSchema),
  membershipController.createPurchaseOrder
);
router.post(
  '/purchase/verify',
  validateRequest(verifyMembershipPaymentSchema),
  membershipController.verifyPurchase
);

router.post(
  '/plans',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validateRequest(createMembershipPlanSchema),
  membershipController.createPlan
);
router.patch(
  '/plans/:id',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validateRequest(updateMembershipPlanSchema),
  membershipController.updatePlan
);

export default router;
