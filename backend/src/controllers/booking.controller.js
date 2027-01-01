import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as bookingService from '../services/booking.service.js';
import { resendBookingConfirmationForUser } from '../services/bookingEmail.service.js';

const getCtx = (req) => ({
  ipAddress: req.ip || '',
  userAgent: req.headers['user-agent'] || '',
});

export const getQuote = asyncHandler(async (req, res) => {
  const quote = await bookingService.quoteBooking({
    customerId: req.auth.userId,
    ...req.body,
  });
  return ApiResponse.ok(res, { quote }, 'Booking quote calculated');
});

export const createBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.createBookingHold(
    {
      customerId: req.auth.userId,
      ...req.body,
    },
    getCtx(req)
  );
  return ApiResponse.created(res, { booking }, 'Booking hold created. Proceed to payment.');
});

export const getMyBookings = asyncHandler(async (req, res) => {
  const bookings = await bookingService.listCustomerBookings(req.auth.userId);
  return ApiResponse.ok(res, { bookings }, 'Customer bookings retrieved');
});

export const getBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.getBookingDetails(req.params.id, req.user);
  return ApiResponse.ok(res, { booking }, 'Booking retrieved');
});

export const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.cancelBooking(
    {
      bookingId: req.params.id,
      actorUser: req.user,
      reason: req.body?.reason,
    },
    getCtx(req)
  );
  return ApiResponse.ok(res, { booking }, 'Booking cancelled');
});

export const listAdminBookings = asyncHandler(async (req, res) => {
  const bookings = await bookingService.listAllBookingsAdmin(req.query);
  return ApiResponse.ok(res, { bookings }, 'All platform bookings retrieved');
});

export const resendConfirmationEmail = asyncHandler(async (req, res) => {
  const delivery = await resendBookingConfirmationForUser({
    bookingId: req.params.id,
    actorUser: req.user,
  });
  return ApiResponse.ok(res, { delivery }, 'Booking confirmation email status updated');
});
