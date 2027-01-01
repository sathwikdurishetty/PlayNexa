import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as categoryService from '../services/category.service.js';

export const getCategories = asyncHandler(async (_req, res) => {
  const categories = await categoryService.listCategories();
  return ApiResponse.ok(res, { categories }, 'Sports categories retrieved');
});

export const getCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.getCategoryBySlugOrId(req.params.slugOrId);
  return ApiResponse.ok(res, { category }, 'Sports category retrieved');
});
