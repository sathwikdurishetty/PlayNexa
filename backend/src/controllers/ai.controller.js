import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as aiService from '../ai/ai.service.js';

export const customerChat = asyncHandler(async (req, res) => {
  const result = await aiService.handleCustomerAiChat({
    user: req.user,
    message: req.body.message,
  });
  return ApiResponse.ok(res, result, 'PlayNexa AI response generated');
});

export const customerRecommendations = asyncHandler(async (req, res) => {
  const result = await aiService.getCustomerRecommendations({ user: req.user });
  return ApiResponse.ok(res, result, 'Personalized recommendations retrieved');
});

export const adminChat = asyncHandler(async (req, res) => {
  const result = await aiService.handleAdminAiChat({
    adminUser: req.user,
    message: req.body.message,
  });
  return ApiResponse.ok(res, result, 'Super Admin AI insights generated');
});
