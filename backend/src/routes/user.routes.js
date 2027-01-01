import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { updateProfileSchema } from '../validators/user.validator.js';
import * as userController from '../controllers/user.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/me', userController.getMe);
router.patch('/me', validateRequest(updateProfileSchema), userController.updateMe);
router.get('/me/saved-facilities', userController.getSavedFacilities);
router.post('/me/saved-facilities/:facilityId', userController.saveFacility);
router.delete('/me/saved-facilities/:facilityId', userController.unsaveFacility);

export default router;
