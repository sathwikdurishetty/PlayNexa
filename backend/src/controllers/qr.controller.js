import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as qrService from '../services/qr.service.js';

export const getBookingQr = asyncHandler(async (req, res) => {
  const qr = await qrService.getBookingQrPass({
    bookingId: req.params.bookingId,
    actorUser: req.user,
  });
  return ApiResponse.ok(res, qr, 'QR booking credential retrieved');
});
