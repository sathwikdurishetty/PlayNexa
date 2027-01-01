import { Router } from 'express';
import { validateRequest } from '../middleware/validate.middleware.js';
import { availabilityQuerySchema } from '../validators/booking.validator.js';
import * as resourceController from '../controllers/resource.controller.js';

const router = Router();
router.get('/', resourceController.getResources);
router.get(
  '/:id/availability',
  validateRequest(availabilityQuerySchema),
  resourceController.getResourceAvailability
);
router.get('/:id', resourceController.getResourceById);
export default router;
