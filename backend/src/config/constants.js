export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  FACILITY_OWNER: 'facility_owner',
  FACILITY_MANAGER: 'facility_manager',
  FACILITY_STAFF: 'facility_staff',
  SUPER_ADMIN: 'super_admin',
});

export const INITIAL_RELEASE_ROLES = Object.freeze([
  ROLES.CUSTOMER,
  ROLES.FACILITY_OWNER,
  ROLES.FACILITY_STAFF,
  ROLES.SUPER_ADMIN,
]);

export const BOOKING_MODELS = Object.freeze({
  TIME_SLOT: 'time_slot',
  FIXED_SESSION: 'fixed_session',
  CAPACITY_SESSION: 'capacity_session',
  PARTICIPANT_BASED: 'participant_based',
  CONFIGURABLE_SESSION: 'configurable_session',
});

export const BOOKING_STATUS = Object.freeze({
  PENDING_PAYMENT: 'pending_payment',
  CONFIRMED: 'confirmed',
  CHECKED_IN: 'checked_in',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
});

export const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  FAILED: 'failed',
  REFUND_PENDING: 'refund_pending',
  REFUNDED: 'refunded',
});

export const QR_STATUS = Object.freeze({
  ACTIVE: 'active',
  USED: 'used',
  REVOKED: 'revoked',
  EXPIRED: 'expired',
});

export const FACILITY_APPROVAL_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  SUSPENDED: 'suspended',
});

export const FACILITY_VERIFICATION_STATUS = Object.freeze({
  DISCOVERED: 'discovered',
  CLAIMED: 'claimed',
  VERIFIED: 'verified',
  BOOKABLE: 'bookable',
});

export const COOKIE_NAMES = Object.freeze({
  ACCESS_TOKEN: 'pn_access',
  REFRESH_TOKEN: 'pn_refresh',
});
