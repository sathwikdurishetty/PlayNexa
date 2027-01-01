import { Booking } from '../models/Booking.model.js';
import { Payment } from '../models/Payment.model.js';
import { QRAccessToken } from '../models/QRAccessToken.model.js';
import { BOOKING_STATUS, PAYMENT_STATUS, ROLES } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import { buildBookingConfirmationEmailTemplate, sendEmail } from './email.service.js';
import { generateQrPngBuffer, issueQrCredentialForBooking } from './qr.service.js';
import { recordAudit } from './audit.service.js';

const formatVenueAddress = (addr) => {
  if (!addr) return 'Venue Address Provided by Partner';
  return [addr.line1, addr.area, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ');
};

const formatDisplayDate = (dateInput) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'full',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(dateInput));

const formatDisplayTime = (dateInput) =>
  new Intl.DateTimeFormat('en-IN', {
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(dateInput));

const formatInr = (paise) => {
  const inr = Math.round(Number(paise || 0) / 100);
  return `₹${inr.toLocaleString('en-IN')}`;
};

/**
 * Atomically claims & sends the PlayNexa booking confirmation + QR pass email.
 * Guaranteed idempotent across duplicate Cashfree webhooks and concurrent verification calls.
 * Email failure NEVER reverses a confirmed booking or paid payment.
 */
export const sendBookingConfirmationWithQrEmail = async (bookingId, { forceRetry = false } = {}) => {
  const claimFilter = {
    _id: bookingId,
    status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CHECKED_IN] },
    ...(forceRetry
      ? { 'confirmationEmail.status': { $ne: 'sending' } }
      : { 'confirmationEmail.status': { $in: ['pending', 'failed', 'skipped', null] } }),
  };

  const claimed = await Booking.findOneAndUpdate(
    claimFilter,
    {
      $set: {
        'confirmationEmail.status': 'sending',
        'confirmationEmail.lastAttemptAt': new Date(),
      },
      $inc: { 'confirmationEmail.attempts': 1 },
    },
    { new: true }
  );

  if (!claimed) {
    return { sent: false, skippedReason: 'already_sent_or_ineligible' };
  }

  try {
    const [booking, payment] = await Promise.all([
      Booking.findById(bookingId)
        .populate('customerId', 'fullName email')
        .populate('facilityId', 'name address')
        .populate('categoryId', 'name')
        .populate('activityId', 'name bookingModel')
        .populate('resourceId', 'name resourceType')
        .lean(),
      Payment.findOne({ bookingId, purpose: 'booking', status: PAYMENT_STATUS.PAID })
        .sort({ paidAt: -1 })
        .lean(),
    ]);

    if (!booking || !booking.customerId?.email) {
      await Booking.updateOne(
        { _id: bookingId },
        {
          $set: {
            'confirmationEmail.status': 'failed',
            'confirmationEmail.lastError': 'Missing customer email on confirmed booking',
          },
        }
      );
      return { sent: false, status: 'failed', reason: 'Missing customer email' };
    }

    let qrDoc = await QRAccessToken.findOne({ bookingId: booking._id }).lean();
    if (!qrDoc) {
      qrDoc = (await issueQrCredentialForBooking(booking)).toObject();
    }

    const qrPngBuffer = await generateQrPngBuffer(qrDoc.qrPayload);
    const qrCid = 'booking-qr@playnexa';

    const durationMinutes = Math.max(
      15,
      Math.round((new Date(booking.endAt).getTime() - new Date(booking.startAt).getTime()) / 60000)
    );

    const unitsLabel =
      booking.unitsBooked > 1
        ? `${booking.unitsBooked} units · ${booking.participantCount} participants`
        : `${booking.unitsBooked} slot · ${booking.participantCount} player(s)`;

    const emailContent = buildBookingConfirmationEmailTemplate({
      customerName: booking.customerId.fullName || 'PlayNexa Athlete',
      bookingReference: booking.bookingReference,
      bookingId: String(booking._id),
      facilityName: booking.facilityId?.name || 'PlayNexa Venue',
      venueAddress: formatVenueAddress(booking.facilityId?.address),
      sportName: booking.categoryId?.name || booking.activityId?.name || 'Sport Session',
      resourceName: booking.resourceId?.name || booking.activityId?.name || 'Court',
      bookingDate: formatDisplayDate(booking.startAt),
      startTime: formatDisplayTime(booking.startAt),
      endTime: formatDisplayTime(booking.endAt),
      durationMinutes,
      unitsLabel,
      amountFormatted: formatInr(payment?.amountPaise ?? booking.pricingBreakdown?.finalPaise),
      paymentStatus: payment?.status === PAYMENT_STATUS.PAID ? 'Paid & Verified' : 'Verified',
      qrCid,
    });

    const emailRes = await sendEmail({
      to: booking.customerId.email,
      subject: emailContent.subject,
      text: emailContent.text,
      html: emailContent.html,
      attachments: [
        {
          filename: `playnexa-qr-${booking.bookingReference}.png`,
          content: qrPngBuffer,
          cid: qrCid,
          contentType: 'image/png',
        },
        {
          filename: `playnexa-pass-${booking.bookingReference}.png`,
          content: qrPngBuffer,
          contentType: 'image/png',
        },
      ],
    });

    if (emailRes.status === 'sent') {
      await Booking.updateOne(
        { _id: bookingId },
        {
          $set: {
            'confirmationEmail.status': 'sent',
            'confirmationEmail.sentAt': new Date(),
            'confirmationEmail.messageId': emailRes.messageId || null,
            'confirmationEmail.lastError': null,
          },
        }
      );

      await recordAudit({
        actorId: booking.customerId._id,
        actorRole: ROLES.CUSTOMER,
        action: 'booking_confirmation_email_sent',
        targetCollection: 'bookings',
        targetId: booking._id,
        metadata: { messageId: emailRes.messageId || null },
      });

      return { sent: true, status: 'sent', messageId: emailRes.messageId || null };
    }

    const nextStatus = emailRes.status === 'skipped_unconfigured' ? 'skipped' : 'failed';
    await Booking.updateOne(
      { _id: bookingId },
      {
        $set: {
          'confirmationEmail.status': nextStatus,
          'confirmationEmail.lastError':
            emailRes.error ||
            (nextStatus === 'skipped' ? 'SMTP not configured on server' : 'Email delivery failed'),
        },
      }
    );

    return { sent: false, status: nextStatus, error: emailRes.error || null };
  } catch (error) {
    logger.error('Failed sending confirmed booking QR email', { bookingId, error });
    await Booking.updateOne(
      { _id: bookingId },
      {
        $set: {
          'confirmationEmail.status': 'failed',
          'confirmationEmail.lastError': error?.message || 'Unexpected email delivery error',
        },
      }
    );
    return { sent: false, status: 'failed', error: error?.message || 'Email delivery failed' };
  }
};

export const resendBookingConfirmationForUser = async ({ bookingId, actorUser }) => {
  const booking = await Booking.findById(bookingId).lean();
  if (!booking) {
    throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');
  }

  const isOwner = String(booking.customerId) === String(actorUser._id);
  const isAdmin = actorUser.role === ROLES.SUPER_ADMIN;
  if (!isOwner && !isAdmin) {
    throw ApiError.forbidden('You do not have access to this booking', 'BOOKING_FORBIDDEN');
  }

  if (![BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CHECKED_IN].includes(booking.status)) {
    throw ApiError.badRequest(
      'Confirmation email and QR pass are only available for confirmed bookings',
      null,
      'BOOKING_NOT_CONFIRMED'
    );
  }

  return sendBookingConfirmationWithQrEmail(booking._id, { forceRetry: true });
};

export const retryPendingConfirmationEmails = async () => {
  const pendingOrFailed = await Booking.find({
    status: { $in: [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CHECKED_IN] },
    'confirmationEmail.status': { $in: ['failed', 'pending'] },
    'confirmationEmail.attempts': { $lt: 5 },
  })
    .select('_id')
    .limit(20)
    .lean();

  let retried = 0;
  for (const row of pendingOrFailed) {
    const res = await sendBookingConfirmationWithQrEmail(row._id, { forceRetry: true });
    if (res.sent) retried += 1;
  }
  return retried;
};
