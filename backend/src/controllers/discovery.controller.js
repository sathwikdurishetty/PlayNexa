import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as discoveryService from '../services/discovery.service.js';

export const getConfig = asyncHandler(async (_req, res) => {
  const config = await discoveryService.getDiscoveryConfig();
  return ApiResponse.ok(res, config, 'Discovery configuration retrieved');
});

export const searchPlaces = asyncHandler(async (req, res) => {
  const result = await discoveryService.discoverFacilitiesAndPlaces(req.query);
  return ApiResponse.ok(res, result, 'Location discovery completed');
});

export const proxyPlacePhoto = asyncHandler(async (req, res) => {
  const { contentType, buffer } = await discoveryService.fetchGooglePlacePhoto({
    name: req.query.name,
    maxWidthPx: req.query.maxWidthPx,
  });
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  return res.send(buffer);
});
