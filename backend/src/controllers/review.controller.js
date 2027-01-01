import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as reviewService from '../services/review.service.js';

export const getReviews = asyncHandler(async (req, res) => {
  const reviews = await reviewService.listPublishedReviews(req.query);
  return ApiResponse.ok(res, { reviews }, 'Reviews retrieved');
});

export const createReview = asyncHandler(async (req, res) => {
  const review = await reviewService.createVerifiedReview({
    customerId: req.auth.userId,
    ...req.body,
  });
  return ApiResponse.created(res, { review }, 'Review submitted');
});
