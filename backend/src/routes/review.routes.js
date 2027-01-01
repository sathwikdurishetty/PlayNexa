import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { createReviewSchema } from '../validators/review.validator.js';
import * as reviewController from '../controllers/review.controller.js';

const router = Router();
router.get('/', reviewController.getReviews);
router.post('/', requireAuth, validateRequest(createReviewSchema), reviewController.createReview);
export default router;
