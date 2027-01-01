import { Router } from 'express';
import * as facilityController from '../controllers/facility.controller.js';

const router = Router();
router.get('/', facilityController.getFacilities);
router.get('/:slugOrId', facilityController.getFacilityBySlugOrId);
export default router;
