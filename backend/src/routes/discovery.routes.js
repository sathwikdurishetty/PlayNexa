import { Router } from 'express';
import * as discoveryController from '../controllers/discovery.controller.js';

const router = Router();

router.get('/config', discoveryController.getConfig);
router.get('/places', discoveryController.searchPlaces);
router.get('/photo', discoveryController.proxyPlacePhoto);

export default router;
