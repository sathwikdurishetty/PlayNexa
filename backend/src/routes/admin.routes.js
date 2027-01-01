import { Router } from 'express';
import { ROLES } from '../config/constants.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import {
  createActivitySchema,
  createCategorySchema,
  createFacilitySchema,
  createResourceSchema,
  updateActivitySchema,
  updateCategorySchema,
  updateFacilitySchema,
  updateResourceSchema,
} from '../validators/catalog.validator.js';
import {
  updateCustomerStatusSchema,
  updateFacilityApprovalSchema,
  updatePlatformSettingsSchema,
  updateReviewVisibilitySchema,
} from '../validators/admin.validator.js';
import * as adminController from '../controllers/admin.controller.js';

const router = Router();

router.use(requireAuth, authorizeRoles(ROLES.SUPER_ADMIN));

router.get('/overview', adminController.getOverview);
router.get('/analytics/utilization', adminController.getUtilization);

router.get('/customers', adminController.listCustomers);
router.get('/owners', adminController.listOwners);
router.patch(
  '/customers/:id/status',
  validateRequest(updateCustomerStatusSchema),
  adminController.setCustomerStatus
);
router.patch(
  '/facilities/:id/approval',
  validateRequest(updateFacilityApprovalSchema),
  adminController.setFacilityApproval
);

router.get('/categories', adminController.listCategories);
router.post('/categories', validateRequest(createCategorySchema), adminController.createCategory);
router.patch('/categories/:id', validateRequest(updateCategorySchema), adminController.updateCategory);

router.get('/facilities', adminController.listFacilities);
router.post('/facilities', validateRequest(createFacilitySchema), adminController.createFacility);
router.patch('/facilities/:id', validateRequest(updateFacilitySchema), adminController.updateFacility);

router.get('/activities', adminController.listActivities);
router.post('/activities', validateRequest(createActivitySchema), adminController.createActivity);
router.patch('/activities/:id', validateRequest(updateActivitySchema), adminController.updateActivity);

router.get('/resources', adminController.listResources);
router.post('/resources', validateRequest(createResourceSchema), adminController.createResource);
router.patch('/resources/:id', validateRequest(updateResourceSchema), adminController.updateResource);

router.get('/reviews', adminController.listReviews);
router.patch(
  '/reviews/:id/visibility',
  validateRequest(updateReviewVisibilitySchema),
  adminController.moderateReview
);

router.get('/audit-logs', adminController.listAuditLogs);
router.get('/settings', adminController.getSettings);
router.put('/settings', validateRequest(updatePlatformSettingsSchema), adminController.updateSettings);

export default router;
