import { QRAccessToken } from '../models/QRAccessToken.model.js';
import { CheckIn } from '../models/CheckIn.model.js';
import { Booking } from '../models/Booking.model.js';
import { BOOKING_STATUS, QR_STATUS } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import { sha256 } from '../utils/crypto.util.js';
import { runWithTransactionRetry } from '../utils/transaction.util.js';
import { verifyQrPayloadSignature } from './qr.service.js';
import { recordAudit } from './audit.service.js';

export const verifyQrAndCheckIn = async (
  { qrPayload, adminUser, verificationMethod = 'qr_scan', ignoreTimeWindow = false },
  reqCtx = {}
) => {
  const { valid, parsed } = verifyQrPayloadSignature(qrPayload);
  if (!valid || !parsed) {
    throw ApiError.badRequest('Invalid or tampered QR credential', null, 'INVALID_QR_SIGNATURE');
  }

  const tokenHash = sha256(qrPayload);
  const qrDoc = await QRAccessToken.findOne({ tokenHash });
  if (!qrDoc) {
    throw ApiError.notFound('QR credential not found', 'QR_NOT_FOUND');
  }

  if (qrDoc.status === QR_STATUS.USED) {
    throw ApiError.conflict('This QR credential has already been checked in', null, 'QR_ALREADY_USED');
  }
  if (qrDoc.status === QR_STATUS.REVOKED) {
    throw ApiError.conflict('This QR credential was revoked', null, 'QR_REVOKED');
  }

  const now = Date.now();
  if (!ignoreTimeWindow && (now < qrDoc.validFrom.getTime() || now > qrDoc.validUntil.getTime())) {
    throw ApiError.badRequest(
      'QR credential is outside its valid check-in time window',
      null,
      'QR_OUTSIDE_WINDOW'
    );
  }

  const booking = await Booking.findById(qrDoc.bookingId)
    .populate('customerId', 'fullName email')
    .populate('facilityId', 'name')
    .populate('resourceId', 'name');
  if (!booking || booking.status !== BOOKING_STATUS.CONFIRMED) {
    throw ApiError.conflict(
      `Booking cannot be checked in (status: ${booking?.status || 'missing'})`,
      null,
      'BOOKING_NOT_ELIGIBLE'
    );
  }

  const checkIn = await runWithTransactionRetry(async (session) => {
    const updatedQr = await QRAccessToken.findOneAndUpdate(
      { _id: qrDoc._id, status: QR_STATUS.ACTIVE },
      { $set: { status: QR_STATUS.USED } },
      { session, new: true }
    );
    if (!updatedQr) {
      throw ApiError.conflict('QR credential has already been redeemed', null, 'QR_ALREADY_USED');
    }

    await Booking.updateOne(
      { _id: booking._id, status: BOOKING_STATUS.CONFIRMED },
      { $set: { status: BOOKING_STATUS.CHECKED_IN } },
      { session }
    );

    const [createdCheckIn] = await CheckIn.create(
      [
        {
          qrTokenId: qrDoc._id,
          bookingId: booking._id,
          facilityId: booking.facilityId?._id || booking.facilityId,
          verifiedByAdminId: adminUser._id,
          verificationMethod,
        },
      ],
      { session }
    );

    return createdCheckIn;
  });

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'qr_checkin_verified',
    targetCollection: 'checkins',
    targetId: checkIn._id,
    ipAddress: reqCtx.ipAddress,
    userAgent: reqCtx.userAgent,
    metadata: { bookingId: booking._id, bookingReference: booking.bookingReference, verificationMethod },
  });

  return {
    checkIn,
    bookingReference: booking.bookingReference,
    bookingId: booking._id,
    checkedInAt: checkIn.checkedInAt,
    customerName: booking.customerId?.fullName || booking.customerId?.email || 'PlayNexa Player',
    customerEmail: booking.customerId?.email || null,
    facilityName: booking.facilityId?.name || '',
    resourceName: booking.resourceId?.name || '',
    startAt: booking.startAt,
    endAt: booking.endAt,
    verificationMethod,
  };
};

export const listRecentCheckIns = async ({ limit = 50 } = {}) =>
  CheckIn.find({})
    .populate('bookingId', 'bookingReference startAt status')
    .populate('facilityId', 'name')
    .populate('verifiedByAdminId', 'fullName email')
    .sort({ checkedInAt: -1 })
    .limit(Math.min(Number(limit) || 50, 100))
    .lean();
