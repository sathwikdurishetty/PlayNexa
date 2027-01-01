import mongoose from 'mongoose';
import {
  BOOKING_MODELS,
  FACILITY_APPROVAL_STATUS,
  FACILITY_VERIFICATION_STATUS,
  ROLES,
} from '../config/constants.js';
import { User } from '../models/User.model.js';
import { Facility } from '../models/Facility.model.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Activity } from '../models/Activity.model.js';
import { Resource } from '../models/Resource.model.js';
import { Booking } from '../models/Booking.model.js';
import { Payment } from '../models/Payment.model.js';
import { PlatformSetting } from '../models/PlatformSetting.model.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './audit.service.js';
import { cancelBooking } from './booking.service.js';
import { verifyQrAndCheckIn } from './checkin.service.js';
import { OTP_PURPOSES } from '../models/OtpToken.model.js';
import { issueOtp } from './otp.service.js';
import { dispatchNotification } from './notification.service.js';

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const slugify = (text) =>
  String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const buildUniqueFacilitySlug = async (baseName) => {
  const base = slugify(baseName) || 'playnexa-venue';
  let candidate = base;
  let suffix = 1;
  while (await Facility.exists({ slug: candidate })) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
  return candidate;
};

export const getOwnedFacilityIds = async (user) => {
  if (user.role === ROLES.SUPER_ADMIN) {
    const all = await Facility.find({}).select('_id').lean();
    return all.map((f) => f._id);
  }
  const owned = await Facility.find({
    $or: [{ ownerId: user._id }, { _id: { $in: user.assignedFacilityIds || [] } }],
  })
    .select('_id')
    .lean();
  return owned.map((f) => f._id);
};

export const assertFacilityOwnership = async (user, facilityId) => {
  if (!mongoose.Types.ObjectId.isValid(facilityId)) {
    throw ApiError.badRequest('Invalid facility identifier', null, 'INVALID_FACILITY_ID');
  }
  const facility = await Facility.findById(facilityId);
  if (!facility) {
    throw ApiError.notFound('Facility not found', 'FACILITY_NOT_FOUND');
  }
  if (user.role === ROLES.SUPER_ADMIN) return facility;

  const isOwner = facility.ownerId && String(facility.ownerId) === String(user._id);
  const isAssigned = (user.assignedFacilityIds || []).some((id) => String(id) === String(facility._id));
  if (!isOwner && !isAssigned) {
    throw ApiError.forbidden('You do not have access to manage this facility', 'FACILITY_FORBIDDEN');
  }
  return facility;
};

export const registerFacilityOwner = async ({ fullName, businessName, email, phone, password }, ctx = {}) => {
  const normalizedEmail = email.toLowerCase().trim();
  const normalizedBusiness = businessName ? businessName.trim() : null;
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    if (existing.isEmailVerified) {
      throw ApiError.conflict('An account with this email already exists', null, 'EMAIL_EXISTS');
    }
    if (existing.role === ROLES.FACILITY_OWNER) {
      if (fullName?.trim()) existing.fullName = fullName.trim();
      if (phone?.trim()) existing.phone = phone.trim();
      if (normalizedBusiness) existing.businessName = normalizedBusiness;
      await existing.save();
    }
    await issueOtp({ user: existing, purpose: OTP_PURPOSES.EMAIL_VERIFY, enforceCooldown: true });
    return { user: existing.toJSON(), requiresVerification: true };
  }

  const passwordHash = await User.hashPassword(password);
  const owner = await User.create({
    fullName: fullName.trim(),
    businessName: normalizedBusiness,
    email: normalizedEmail,
    phone: phone ? phone.trim() : null,
    passwordHash,
    role: ROLES.FACILITY_OWNER,
    isEmailVerified: false,
  });

  await issueOtp({ user: owner, purpose: OTP_PURPOSES.EMAIL_VERIFY });
  await recordAudit({
    actorId: owner._id,
    actorRole: owner.role,
    action: 'facility_owner_registered',
    targetCollection: 'users',
    targetId: owner._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return { user: owner.toJSON(), requiresVerification: true };
};

export const registerStaffRequest = async (
  { fullName, email, phone, businessName, facilityId },
  ctx = {}
) => {
  const normalizedEmail = email.toLowerCase().trim();
  const cleanBusinessName = businessName.trim();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    if (existing.isEmailVerified || existing.role !== ROLES.FACILITY_STAFF) {
      throw ApiError.conflict('An account with this email already exists', null, 'EMAIL_EXISTS');
    }
  }

  let matchedFacility = null;
  if (facilityId && mongoose.Types.ObjectId.isValid(facilityId)) {
    matchedFacility = await Facility.findById(facilityId).select('_id name ownerId').lean();
    if (!matchedFacility) {
      throw ApiError.notFound('Invited facility was not found', 'BUSINESS_NOT_FOUND');
    }
  } else {
    const businessRegex = new RegExp(`^${escapeRegex(cleanBusinessName)}$`, 'i');
    matchedFacility = await Facility.findOne({ name: businessRegex }).select('_id name ownerId').lean();

    if (!matchedFacility) {
      const matchedOwner = await User.findOne({
        role: { $in: [ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER] },
        businessName: businessRegex,
      })
        .select('_id businessName')
        .lean();

      if (!matchedOwner) {
        throw ApiError.notFound(
          'No registered sports business matched that name. Please verify the business name or use an invitation link from your facility owner.',
          'BUSINESS_NOT_FOUND'
        );
      }

      matchedFacility = await Facility.findOne({ ownerId: matchedOwner._id })
        .select('_id name ownerId')
        .lean();
    }
  }

  if (existing && existing.role === ROLES.FACILITY_STAFF && !existing.isEmailVerified) {
    existing.fullName = fullName.trim();
    existing.phone = phone.trim();
    existing.businessName = matchedFacility?.name || cleanBusinessName;
    existing.requestedFacilityId = matchedFacility?._id || null;
    existing.staffApprovalStatus = 'pending';
    await existing.save();

    await issueOtp({ user: existing, purpose: OTP_PURPOSES.EMAIL_VERIFY, enforceCooldown: true });
    return { user: existing.toJSON(), requiresVerification: true, approvalStatus: 'pending' };
  }

  const passwordHash = await User.hashPassword(ctx.password);
  const staffUser = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    phone: phone.trim(),
    businessName: matchedFacility?.name || cleanBusinessName,
    passwordHash,
    role: ROLES.FACILITY_STAFF,
    requestedFacilityId: matchedFacility?._id || null,
    assignedFacilityIds: [],
    staffApprovalStatus: 'pending',
    isEmailVerified: false,
    isActive: true,
  });

  await issueOtp({ user: staffUser, purpose: OTP_PURPOSES.EMAIL_VERIFY });
  await recordAudit({
    actorId: staffUser._id,
    actorRole: staffUser.role,
    action: 'staff_registration_requested',
    targetCollection: 'users',
    targetId: staffUser._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    metadata: { businessName: staffUser.businessName, requestedFacilityId: staffUser.requestedFacilityId },
  });

  return { user: staffUser.toJSON(), requiresVerification: true, approvalStatus: 'pending' };
};

export const submitPartnerFacility = async (user, payload, ctx = {}) => {
  if (![ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER, ROLES.SUPER_ADMIN].includes(user.role)) {
    throw ApiError.forbidden('Only facility owners can register partner venues', 'OWNER_ROLE_REQUIRED');
  }

  const slug = await buildUniqueFacilitySlug(payload.name);
  const facility = await Facility.create({
    name: payload.name.trim(),
    slug,
    description: payload.description || '',
    address: payload.address,
    location: payload.coordinates
      ? { type: 'Point', coordinates: [payload.coordinates.lng, payload.coordinates.lat] }
      : { type: 'Point', coordinates: [78.4867, 17.385] },
    contact: payload.contact || { phone: user.phone || '', email: user.email },
    images: payload.images || [],
    amenities: payload.amenities || [],
    operatingHours: payload.operatingHours,
    googlePlaceId: payload.googlePlaceId || null,
    listingSource: payload.googlePlaceId ? 'google_places' : 'partner_registered',
    verificationStatus: payload.googlePlaceId
      ? FACILITY_VERIFICATION_STATUS.CLAIMED
      : FACILITY_VERIFICATION_STATUS.CLAIMED,
    approvalStatus:
      user.role === ROLES.SUPER_ADMIN
        ? FACILITY_APPROVAL_STATUS.APPROVED
        : FACILITY_APPROVAL_STATUS.PENDING,
    ownerId: user._id,
    businessRegistrationNote: payload.businessRegistrationNote || '',
    isActive: true,
  });

  await User.updateOne({ _id: user._id }, { $addToSet: { assignedFacilityIds: facility._id } });

  // Create initial sports activities and courts if provided
  if (Array.isArray(payload.courts) && payload.courts.length > 0) {
    const categories = await SportsCategory.find({}).lean();
    for (const court of payload.courts) {
      const cat =
        categories.find((c) => c.slug === court.categorySlug || String(c._id) === String(court.categoryId)) ||
        categories[0];
      if (!cat) continue;

      const actSlug = slugify(`${cat.slug}-${facility.slug}`);
      const activity = await Activity.findOneAndUpdate(
        { facilityId: facility._id, categoryId: cat._id },
        {
          $setOnInsert: {
            facilityId: facility._id,
            categoryId: cat._id,
            name: `${cat.name} Courts`,
            slug: actSlug,
            bookingModel: BOOKING_MODELS.TIME_SLOT,
            defaultDurationMinutes: court.slotDurationMinutes || 60,
            isActive: true,
          },
        },
        { upsert: true, new: true }
      );

      await Resource.create({
        facilityId: facility._id,
        activityId: activity._id,
        categoryId: cat._id,
        name: court.name,
        resourceType: court.resourceType || 'court',
        capacity: Number(court.capacity) || 1,
        slotDurationMinutes: Number(court.slotDurationMinutes) || 60,
        allowedDurations: [Number(court.slotDurationMinutes) || 60],
        pricing: {
          unitType: Number(court.capacity) > 1 ? 'per_person' : 'per_slot',
          basePricePaise: Math.round(Number(court.priceInr || 600) * 100),
          currency: 'INR',
        },
        isActive: true,
      });
    }
  }

  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: payload.googlePlaceId ? 'partner_facility_claimed' : 'partner_facility_submitted',
    targetCollection: 'facilities',
    targetId: facility._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    metadata: { name: facility.name, approvalStatus: facility.approvalStatus },
  });

  return facility;
};

export const getOwnerDashboardOverview = async (user) => {
  const facilityIds = await getOwnedFacilityIds(user);
  const [facilities, resources, bookings, payments, settings] = await Promise.all([
    Facility.find({ _id: { $in: facilityIds } }).sort({ createdAt: -1 }).lean(),
    Resource.find({ facilityId: { $in: facilityIds } })
      .populate('activityId', 'name')
      .populate('categoryId', 'name slug')
      .lean(),
    Booking.find({ facilityId: { $in: facilityIds } })
      .populate('customerId', 'fullName email phone')
      .populate('facilityId', 'name')
      .populate('resourceId', 'name')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    Payment.find({ facilityId: { $in: facilityIds }, status: 'paid' }).lean(),
    PlatformSetting.findOne({ key: 'global' }).lean(),
  ]);

  const isStaffUser = user.role === ROLES.FACILITY_STAFF;
  const grossRevenuePaise = isStaffUser ? null : payments.reduce((sum, p) => sum + (p.amountPaise || 0), 0);
  const commissionPaise = isStaffUser ? null : payments.reduce((sum, p) => sum + (p.commissionPaise || 0), 0);
  const netPayoutPaise = isStaffUser
    ? null
    : payments.reduce(
        (sum, p) => sum + (p.ownerPayoutPaise || Math.max((p.amountPaise || 0) - (p.commissionPaise || 0), 0)),
        0
      );

  return {
    kpis: {
      totalFacilities: facilities.length,
      approvedFacilities: facilities.filter((f) => f.approvalStatus === FACILITY_APPROVAL_STATUS.APPROVED).length,
      pendingApprovals: facilities.filter((f) => f.approvalStatus === FACILITY_APPROVAL_STATUS.PENDING).length,
      totalCourts: resources.length,
      totalBookings: bookings.length,
      grossRevenuePaise,
      commissionPaise,
      netPayoutPaise,
      defaultCommissionPercent: settings?.defaultCommissionPercent ?? 10,
    },
    facilities,
    resources,
    bookings,
  };
};

export const updateOwnedFacility = async (user, facilityId, updates, ctx = {}) => {
  if (user.role === ROLES.FACILITY_STAFF) {
    throw ApiError.forbidden('Staff members cannot modify facility settings', 'STAFF_FORBIDDEN');
  }
  const facility = await assertFacilityOwnership(user, facilityId);

  const allowed = ['name', 'description', 'contact', 'images', 'amenities', 'operatingHours', 'bookingPolicy'];
  for (const key of allowed) {
    if (updates[key] !== undefined) {
      facility[key] = updates[key];
    }
  }
  await facility.save();

  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: 'owner_facility_updated',
    targetCollection: 'facilities',
    targetId: facility._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return facility;
};

export const addCourtToOwnedFacility = async (user, facilityId, payload, ctx = {}) => {
  if (user.role === ROLES.FACILITY_STAFF) {
    throw ApiError.forbidden('Staff members cannot add courts', 'STAFF_FORBIDDEN');
  }
  const facility = await assertFacilityOwnership(user, facilityId);

  const category = payload.categoryId
    ? await SportsCategory.findById(payload.categoryId)
    : await SportsCategory.findOne({ slug: (payload.categorySlug || 'badminton').toLowerCase() });
  if (!category) {
    throw ApiError.notFound('Sports category not found', 'CATEGORY_NOT_FOUND');
  }

  const activity = await Activity.findOneAndUpdate(
    { facilityId: facility._id, categoryId: category._id },
    {
      $setOnInsert: {
        facilityId: facility._id,
        categoryId: category._id,
        name: payload.activityName || `${category.name} Courts`,
        slug: slugify(`${category.slug}-${facility.slug}`),
        bookingModel: payload.bookingModel || BOOKING_MODELS.TIME_SLOT,
        defaultDurationMinutes: Number(payload.slotDurationMinutes) || 60,
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );

  const resource = await Resource.create({
    facilityId: facility._id,
    activityId: activity._id,
    categoryId: category._id,
    name: payload.name,
    resourceType: payload.resourceType || 'court',
    capacity: Number(payload.capacity) || 1,
    slotDurationMinutes: Number(payload.slotDurationMinutes) || 60,
    allowedDurations: payload.allowedDurations?.length
      ? payload.allowedDurations
      : [Number(payload.slotDurationMinutes) || 60],
    pricing: {
      unitType: Number(payload.capacity) > 1 ? 'per_person' : 'per_slot',
      basePricePaise: Math.round(Number(payload.priceInr || 500) * 100),
      weekendPricePaise: payload.weekendPriceInr ? Math.round(Number(payload.weekendPriceInr) * 100) : null,
      currency: 'INR',
    },
    isActive: true,
  });

  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: 'owner_court_created',
    targetCollection: 'resources',
    targetId: resource._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return resource;
};

export const updateOwnedCourt = async (user, resourceId, updates, ctx = {}) => {
  if (user.role === ROLES.FACILITY_STAFF) {
    throw ApiError.forbidden('Staff members cannot modify courts', 'STAFF_FORBIDDEN');
  }
  const resource = await Resource.findById(resourceId);
  if (!resource) throw ApiError.notFound('Court not found', 'RESOURCE_NOT_FOUND');
  await assertFacilityOwnership(user, resource.facilityId);

  if (updates.name !== undefined) resource.name = updates.name;
  if (updates.isActive !== undefined) resource.isActive = updates.isActive;
  if (updates.maintenanceStatus !== undefined) resource.maintenanceStatus = updates.maintenanceStatus;
  if (updates.slotDurationMinutes !== undefined) {
    resource.slotDurationMinutes = Number(updates.slotDurationMinutes);
    resource.allowedDurations = [Number(updates.slotDurationMinutes)];
  }
  if (updates.priceInr !== undefined) {
    resource.pricing.basePricePaise = Math.round(Number(updates.priceInr) * 100);
  }
  await resource.save();

  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: 'owner_court_updated',
    targetCollection: 'resources',
    targetId: resource._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return resource;
};

export const verifyOwnerQrCheckIn = async (
  user,
  { qrPayload, verificationMethod = 'qr_scan', ignoreTimeWindow = false },
  ctx = {}
) => {
  const facilityIds = await getOwnedFacilityIds(user);
  const { parsed } = await import('./qr.service.js').then((m) => m.verifyQrPayloadSignature(qrPayload));
  if (parsed?.fid && !facilityIds.some((id) => String(id) === String(parsed.fid))) {
    throw ApiError.forbidden(
      'Cross-facility QR check-in is strictly prohibited',
      'CROSS_FACILITY_QR_FORBIDDEN'
    );
  }
  return verifyQrAndCheckIn(
    { qrPayload, adminUser: user, verificationMethod, ignoreTimeWindow },
    ctx
  );
};

export const cancelOwnedFacilityBooking = async (user, bookingId, reason, ctx = {}) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');
  await assertFacilityOwnership(user, booking.facilityId);
  return cancelBooking({ bookingId, actorUser: { ...user, role: ROLES.SUPER_ADMIN }, reason }, ctx);
};

export const listFacilityStaff = async (user) => {
  if (user.role === ROLES.FACILITY_STAFF) {
    throw ApiError.forbidden('Staff cannot manage facility staff accounts', 'STAFF_FORBIDDEN');
  }
  const facilityIds = await getOwnedFacilityIds(user);
  const ownedFacilities = await Facility.find({ _id: { $in: facilityIds } }).select('name').lean();
  const businessRegexes = [user.businessName, ...ownedFacilities.map((f) => f.name)]
    .map((n) => (n ? String(n).trim() : ''))
    .filter(Boolean)
    .map((n) => new RegExp(`^${escapeRegex(n)}$`, 'i'));

  const orConditions = [
    { assignedFacilityIds: { $in: facilityIds } },
    { requestedFacilityId: { $in: facilityIds } },
  ];
  if (businessRegexes.length > 0) {
    orConditions.push({ businessName: { $in: businessRegexes } });
  }

  const staff = await User.find({
    role: ROLES.FACILITY_STAFF,
    $or: orConditions,
  })
    .select(
      'fullName email phone businessName role isEmailVerified isActive staffApprovalStatus requestedFacilityId assignedFacilityIds approvedAt createdAt'
    )
    .sort({ createdAt: -1 })
    .lean();
  return staff;
};

export const createFacilityStaff = async (user, { facilityId, fullName, email, phone, password }, ctx = {}) => {
  if (user.role === ROLES.FACILITY_STAFF) {
    throw ApiError.forbidden('Staff cannot add other staff', 'STAFF_FORBIDDEN');
  }
  const facility = await assertFacilityOwnership(user, facilityId);

  const normalizedEmail = email.toLowerCase().trim();
  if (await User.exists({ email: normalizedEmail })) {
    throw ApiError.conflict('Email is already registered', null, 'EMAIL_EXISTS');
  }

  const passwordHash = await User.hashPassword(password);
  const staffUser = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    phone: phone || null,
    businessName: facility.name,
    passwordHash,
    role: ROLES.FACILITY_STAFF,
    requestedFacilityId: facility._id,
    assignedFacilityIds: [facilityId],
    staffApprovalStatus: 'approved',
    approvedByOwnerId: user._id,
    approvedAt: new Date(),
    isEmailVerified: true,
    isActive: true,
  });

  await recordAudit({
    actorId: user._id,
    actorRole: user.role,
    action: 'facility_staff_created',
    targetCollection: 'users',
    targetId: staffUser._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return staffUser.toJSON();
};

export const decideStaffRequest = async (ownerUser, staffId, { decision, facilityId }, ctx = {}) => {
  if (ownerUser.role === ROLES.FACILITY_STAFF) {
    throw ApiError.forbidden('Staff cannot approve or reject staff requests', 'STAFF_FORBIDDEN');
  }
  if (!mongoose.Types.ObjectId.isValid(staffId)) {
    throw ApiError.badRequest('Invalid staff account identifier', null, 'INVALID_STAFF_ID');
  }

  const staffUser = await User.findById(staffId);
  if (!staffUser || staffUser.role !== ROLES.FACILITY_STAFF) {
    throw ApiError.notFound('Staff request not found', 'STAFF_NOT_FOUND');
  }

  const facilityIds = await getOwnedFacilityIds(ownerUser);
  const ownedFacilities = await Facility.find({ _id: { $in: facilityIds } }).select('_id name').lean();
  const ownedIdSet = new Set(ownedFacilities.map((f) => String(f._id)));
  const ownerNames = [ownerUser.businessName, ...ownedFacilities.map((f) => f.name)]
    .map((n) => (n ? String(n).trim().toLowerCase() : ''))
    .filter(Boolean);

  const matchesOwnedFacility =
    (staffUser.requestedFacilityId && ownedIdSet.has(String(staffUser.requestedFacilityId))) ||
    (staffUser.assignedFacilityIds || []).some((id) => ownedIdSet.has(String(id))) ||
    (staffUser.businessName && ownerNames.includes(staffUser.businessName.trim().toLowerCase()));

  if (ownerUser.role !== ROLES.SUPER_ADMIN && !matchesOwnedFacility) {
    throw ApiError.forbidden('You do not have access to review this staff request', 'STAFF_DECISION_FORBIDDEN');
  }

  if (decision === 'approve') {
    let targetFacilityId = null;
    if (facilityId) {
      await assertFacilityOwnership(ownerUser, facilityId);
      targetFacilityId = facilityId;
    } else if (staffUser.requestedFacilityId && ownedIdSet.has(String(staffUser.requestedFacilityId))) {
      targetFacilityId = staffUser.requestedFacilityId;
    } else if (ownedFacilities[0]?._id) {
      targetFacilityId = ownedFacilities[0]._id;
    }

    if (!targetFacilityId) {
      throw ApiError.badRequest(
        'Please submit or link your facility profile before approving staff access.',
        null,
        'FACILITY_REQUIRED'
      );
    }

    const existingIds = (staffUser.assignedFacilityIds || []).map((id) => String(id));
    if (!existingIds.includes(String(targetFacilityId))) {
      existingIds.push(String(targetFacilityId));
    }

    staffUser.assignedFacilityIds = existingIds;
    staffUser.requestedFacilityId = targetFacilityId;
    staffUser.staffApprovalStatus = 'approved';
    staffUser.approvedByOwnerId = ownerUser._id;
    staffUser.approvedAt = new Date();
    staffUser.isActive = true;
    await staffUser.save();

    await dispatchNotification({
      userId: staffUser._id,
      email: staffUser.email,
      type: 'security',
      channel: 'in_app',
      title: 'Staff Access Approved',
      message: `Your staff access for ${staffUser.businessName || 'your sports venue'} has been approved.`,
    });

    await recordAudit({
      actorId: ownerUser._id,
      actorRole: ownerUser.role,
      action: 'staff_request_approved',
      targetCollection: 'users',
      targetId: staffUser._id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { facilityId: String(targetFacilityId) },
    });

    return staffUser.toJSON();
  }

  staffUser.staffApprovalStatus = 'rejected';
  staffUser.assignedFacilityIds = [];
  staffUser.approvedByOwnerId = ownerUser._id;
  staffUser.approvedAt = new Date();
  await staffUser.save();

  await recordAudit({
    actorId: ownerUser._id,
    actorRole: ownerUser.role,
    action: 'staff_request_rejected',
    targetCollection: 'users',
    targetId: staffUser._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return staffUser.toJSON();
};
