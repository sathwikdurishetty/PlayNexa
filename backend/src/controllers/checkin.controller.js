import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as checkinService from '../services/checkin.service.js';

export const verifyCheckIn = asyncHandler(async (req, res) => {
  const result = await checkinService.verifyQrAndCheckIn(
    {
      ...req.body,
      adminUser: req.user,
    },
    {
      ipAddress: req.ip || '',
      userAgent: req.headers['user-agent'] || '',
    }
  );
  return ApiResponse.ok(res, result, 'Booking QR verified and checked in');
});

export const getCheckIns = asyncHandler(async (req, res) => {
  const checkIns = await checkinService.listRecentCheckIns({ limit: req.query.limit });
  return ApiResponse.ok(res, { checkIns }, 'Recent check-ins retrieved');
});
