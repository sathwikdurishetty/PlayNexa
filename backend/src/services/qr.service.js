import QRCode from 'qrcode';
import { env } from '../config/env.js';
import { QRAccessToken } from '../models/QRAccessToken.model.js';
import { Booking } from '../models/Booking.model.js';
import { BOOKING_STATUS, QR_STATUS, ROLES } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import {
  createHmacSignature,
  generateRandomToken,
  sha256,
  timingSafeHexEqual,
} from '../utils/crypto.util.js';

const getQrSecret = () => process.env.QR_HMAC_SECRET || env.QR_HMAC_SECRET;

export const issueQrCredentialForBooking = async (booking, session = null) => {
  const existing = await QRAccessToken.findOne({ bookingId: booking._id }).session(session);
  if (existing) {
    return existing;
  }

  const nonce = generateRandomToken(16);
  const sigInput = `${booking._id}:${booking.facilityId}:${booking.resourceId}:${nonce}`;
  const signature = createHmacSignature(sigInput, getQrSecret());

  // Non-PII opaque payload: contains only IDs, nonce, and HMAC signature
  const qrPayload = JSON.stringify({
    bid: String(booking._id),
    fid: String(booking.facilityId),
    rid: String(booking.resourceId),
    n: nonce,
    s: signature,
  });

  const validFrom = new Date(booking.startAt.getTime() - 60 * 60 * 1000);
  const validUntil = new Date(booking.endAt.getTime() + 30 * 60 * 1000);

  const [created] = await QRAccessToken.create(
    [
      {
        bookingId: booking._id,
        customerId: booking.customerId,
        facilityId: booking.facilityId,
        resourceId: booking.resourceId,
        tokenHash: sha256(qrPayload),
        qrPayload,
        validFrom,
        validUntil,
        status: QR_STATUS.ACTIVE,
      },
    ],
    session ? { session } : {}
  );

  return created;
};

export const verifyQrPayloadSignature = (rawPayload) => {
  let parsed;
  try {
    parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
  } catch {
    return { valid: false, parsed: null };
  }

  if (!parsed?.bid || !parsed?.fid || !parsed?.rid || !parsed?.n || !parsed?.s) {
    return { valid: false, parsed: null };
  }

  const sigInput = `${parsed.bid}:${parsed.fid}:${parsed.rid}:${parsed.n}`;
  const expected = createHmacSignature(sigInput, getQrSecret());
  return { valid: timingSafeHexEqual(expected, parsed.s), parsed };
};

export const generateQrPngBuffer = async (qrPayload) =>
  QRCode.toBuffer(qrPayload, {
    width: 320,
    margin: 2,
    color: {
      dark: '#222321',
      light: '#F5F1E9',
    },
  });

export const getBookingQrPass = async ({ bookingId, actorUser }) => {
  const booking = await Booking.findById(bookingId)
    .populate('facilityId', 'name address.city')
    .populate('resourceId', 'name')
    .lean();

  if (!booking) {
    throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');
  }

  const isOwner = String(booking.customerId) === String(actorUser._id);
  if (!isOwner && actorUser.role !== ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('You do not have access to this QR pass', 'QR_FORBIDDEN');
  }

  if (![BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CHECKED_IN].includes(booking.status)) {
    throw ApiError.badRequest('QR pass is available only for confirmed bookings', null, 'BOOKING_NOT_CONFIRMED');
  }

  let qrDoc = await QRAccessToken.findOne({ bookingId: booking._id }).lean();
  if (!qrDoc) {
    qrDoc = (await issueQrCredentialForBooking(booking)).toObject();
  }

  const qrDataUrl = await QRCode.toDataURL(qrDoc.qrPayload, {
    width: 280,
    margin: 2,
    color: {
      dark: '#F5F2EB',
      light: '#09090B',
    },
  });

  return {
    bookingReference: booking.bookingReference,
    facilityName: booking.facilityId?.name || '',
    resourceName: booking.resourceId?.name || '',
    startAt: booking.startAt,
    endAt: booking.endAt,
    status: qrDoc.status,
    validFrom: qrDoc.validFrom,
    validUntil: qrDoc.validUntil,
    qrPayload: qrDoc.qrPayload,
    qrDataUrl,
  };
};
