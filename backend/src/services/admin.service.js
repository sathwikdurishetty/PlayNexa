import mongoose from 'mongoose';
import { FACILITY_APPROVAL_STATUS, FACILITY_VERIFICATION_STATUS, ROLES } from '../config/constants.js';
import { User } from '../models/User.model.js';
import { Session } from '../models/Session.model.js';
import { Facility } from '../models/Facility.model.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Activity } from '../models/Activity.model.js';
import { Resource } from '../models/Resource.model.js';
import { Review } from '../models/Review.model.js';
import { AuditLog } from '../models/AuditLog.model.js';
import { PlatformSetting } from '../models/PlatformSetting.model.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './audit.service.js';
import { recalculateFacilityRating } from './review.service.js';

const slugify = (text) =>
  String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// Customers
export const listCustomers = async ({ q = '', status = '', page = 1, limit = 20 } = {}) => {
  const filter = { role: ROLES.CUSTOMER };
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;
  if (q && q.trim()) {
    const regex = { $regex: q.trim(), $options: 'i' };
    filter.$or = [{ fullName: regex }, { email: regex }, { phone: regex }];
  }

  const pageNum = Math.max(Number(page) || 1, 1);
  const limitNum = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const [customers, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    customers: customers.map(({ passwordHash, failedLoginAttempts, lockUntil, ...safe }) => safe),
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
  };
};

export const updateCustomerStatus = async (adminUser, customerId, { isActive }, ctx = {}) => {
  const customer = await User.findOne({ _id: customerId, role: ROLES.CUSTOMER });
  if (!customer) {
    throw ApiError.notFound('Customer not found', 'CUSTOMER_NOT_FOUND');
  }

  customer.isActive = isActive;
  await customer.save();

  if (!isActive) {
    await Session.updateMany(
      { userId: customer._id, isRevoked: false },
      { $set: { isRevoked: true, revokedAt: new Date(), revokedReason: 'admin_disabled_account' } }
    );
  }

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: isActive ? 'customer_activated' : 'customer_deactivated',
    targetCollection: 'users',
    targetId: customer._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return customer.toJSON();
};

// Categories
export const listAllCategories = async () =>
  SportsCategory.find({}).sort({ displayOrder: 1, name: 1 }).lean();

export const createCategory = async (adminUser, data, ctx = {}) => {
  const slug = data.slug ? slugify(data.slug) : slugify(data.name);
  const existing = await SportsCategory.findOne({ slug });
  if (existing) {
    throw ApiError.conflict(`Category slug '${slug}' already exists`, null, 'DUPLICATE_CATEGORY');
  }

  const category = await SportsCategory.create({
    name: data.name,
    slug,
    description: data.description || '',
    iconKey: data.iconKey || 'sport',
    bannerImage: data.bannerImage || '',
    displayOrder: data.displayOrder ?? 0,
    isActive: data.isActive ?? true,
  });

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'category_created',
    targetCollection: 'sportscategories',
    targetId: category._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    metadata: { name: category.name, slug: category.slug },
  });

  return category;
};

export const updateCategory = async (adminUser, categoryId, data, ctx = {}) => {
  const updates = { ...data };
  if (updates.slug) updates.slug = slugify(updates.slug);

  const category = await SportsCategory.findByIdAndUpdate(
    categoryId,
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!category) {
    throw ApiError.notFound('Sports category not found', 'CATEGORY_NOT_FOUND');
  }

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'category_updated',
    targetCollection: 'sportscategories',
    targetId: category._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return category;
};

// Facilities
export const listAllFacilities = async ({ q = '', approvalStatus = '' } = {}) => {
  const filter = {};
  if (approvalStatus) filter.approvalStatus = approvalStatus;
  if (q && q.trim()) {
    const regex = { $regex: q.trim(), $options: 'i' };
    filter.$or = [{ name: regex }, { 'address.city': regex }];
  }
  return Facility.find(filter).populate('ownerId', 'fullName email phone').sort({ createdAt: -1 }).lean();
};

export const listFacilityOwners = async () => {
  const owners = await User.find({ role: { $in: [ROLES.FACILITY_OWNER, ROLES.FACILITY_MANAGER] } })
    .populate('assignedFacilityIds', 'name slug approvalStatus address.city')
    .sort({ createdAt: -1 })
    .lean();
  return owners.map(({ passwordHash, failedLoginAttempts, lockUntil, ...safe }) => safe);
};

export const updateFacilityApproval = async (
  adminUser,
  facilityId,
  { approvalStatus, commissionPercent, rejectionReason },
  ctx = {}
) => {
  const updates = {
    approvalStatus,
    verificationStatus:
      approvalStatus === FACILITY_APPROVAL_STATUS.APPROVED
        ? FACILITY_VERIFICATION_STATUS.BOOKABLE
        : FACILITY_VERIFICATION_STATUS.CLAIMED,
  };
  if (commissionPercent !== undefined) updates.commissionPercent = commissionPercent;
  if (rejectionReason !== undefined) updates.rejectionReason = rejectionReason;

  const facility = await Facility.findByIdAndUpdate(
    facilityId,
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!facility) {
    throw ApiError.notFound('Facility not found', 'FACILITY_NOT_FOUND');
  }

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: `facility_approval_${approvalStatus}`,
    targetCollection: 'facilities',
    targetId: facility._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    metadata: { approvalStatus, commissionPercent },
  });

  return facility;
};

export const createFacility = async (adminUser, data, ctx = {}) => {
  const slug = data.slug ? slugify(data.slug) : slugify(data.name);
  const existing = await Facility.findOne({ slug });
  if (existing) {
    throw ApiError.conflict(`Facility slug '${slug}' already exists`, null, 'DUPLICATE_FACILITY');
  }

  const facility = await Facility.create({
    ...data,
    slug,
  });

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'facility_created',
    targetCollection: 'facilities',
    targetId: facility._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    metadata: { name: facility.name },
  });

  return facility;
};

export const updateFacility = async (adminUser, facilityId, data, ctx = {}) => {
  const updates = { ...data };
  if (updates.slug) updates.slug = slugify(updates.slug);

  const facility = await Facility.findByIdAndUpdate(
    facilityId,
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!facility) {
    throw ApiError.notFound('Facility not found', 'FACILITY_NOT_FOUND');
  }

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'facility_updated',
    targetCollection: 'facilities',
    targetId: facility._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return facility;
};

// Activities
export const listAllActivities = async ({ facilityId = '' } = {}) => {
  const filter = {};
  if (facilityId && mongoose.Types.ObjectId.isValid(facilityId)) {
    filter.facilityId = facilityId;
  }
  return Activity.find(filter)
    .populate('facilityId', 'name slug')
    .populate('categoryId', 'name slug')
    .sort({ createdAt: -1 })
    .lean();
};

export const createActivity = async (adminUser, data, ctx = {}) => {
  const [facility, category] = await Promise.all([
    Facility.findById(data.facilityId),
    SportsCategory.findById(data.categoryId),
  ]);
  if (!facility) throw ApiError.notFound('Target facility not found', 'FACILITY_NOT_FOUND');
  if (!category) throw ApiError.notFound('Target category not found', 'CATEGORY_NOT_FOUND');

  const slug = data.slug ? slugify(data.slug) : slugify(data.name);
  const activity = await Activity.create({ ...data, slug });

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'activity_created',
    targetCollection: 'activities',
    targetId: activity._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    metadata: { name: activity.name, facilityId: facility._id },
  });

  return activity;
};

export const updateActivity = async (adminUser, activityId, data, ctx = {}) => {
  const updates = { ...data };
  if (updates.slug) updates.slug = slugify(updates.slug);

  const activity = await Activity.findByIdAndUpdate(
    activityId,
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!activity) throw ApiError.notFound('Activity not found', 'ACTIVITY_NOT_FOUND');

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'activity_updated',
    targetCollection: 'activities',
    targetId: activity._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return activity;
};

// Resources
export const listAllResources = async ({ facilityId = '', activityId = '' } = {}) => {
  const filter = {};
  if (facilityId && mongoose.Types.ObjectId.isValid(facilityId)) filter.facilityId = facilityId;
  if (activityId && mongoose.Types.ObjectId.isValid(activityId)) filter.activityId = activityId;

  return Resource.find(filter)
    .populate('facilityId', 'name')
    .populate('activityId', 'name bookingModel')
    .populate('categoryId', 'name')
    .sort({ createdAt: -1 })
    .lean();
};

export const createResource = async (adminUser, data, ctx = {}) => {
  const activity = await Activity.findById(data.activityId);
  if (!activity) throw ApiError.notFound('Target activity not found', 'ACTIVITY_NOT_FOUND');

  const resource = await Resource.create({
    ...data,
    facilityId: activity.facilityId,
    categoryId: activity.categoryId,
  });

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'resource_created',
    targetCollection: 'resources',
    targetId: resource._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    metadata: { name: resource.name, capacity: resource.capacity },
  });

  return resource;
};

export const updateResource = async (adminUser, resourceId, data, ctx = {}) => {
  const resource = await Resource.findByIdAndUpdate(
    resourceId,
    { $set: data },
    { new: true, runValidators: true }
  );
  if (!resource) throw ApiError.notFound('Resource not found', 'RESOURCE_NOT_FOUND');

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'resource_updated',
    targetCollection: 'resources',
    targetId: resource._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return resource;
};

// Reviews Moderation
export const listAllReviews = async () =>
  Review.find({})
    .populate('customerId', 'fullName email')
    .populate('facilityId', 'name')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

export const updateReviewVisibility = async (adminUser, reviewId, { isPublished }, ctx = {}) => {
  const review = await Review.findByIdAndUpdate(
    reviewId,
    { $set: { isPublished, moderatedBy: adminUser._id } },
    { new: true }
  );
  if (!review) throw ApiError.notFound('Review not found', 'REVIEW_NOT_FOUND');

  await recalculateFacilityRating(review.facilityId);
  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'review_moderated',
    targetCollection: 'reviews',
    targetId: review._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
    metadata: { isPublished },
  });

  return review;
};

// Audit Logs & Settings
export const listAuditLogs = async ({ action = '', page = 1, limit = 30 } = {}) => {
  const filter = {};
  if (action && action.trim()) {
    filter.action = { $regex: action.trim(), $options: 'i' };
  }
  const pageNum = Math.max(Number(page) || 1, 1);
  const limitNum = Math.min(Math.max(Number(limit) || 30, 1), 100);

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actorId', 'fullName email role')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    logs,
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
  };
};

export const getPlatformSettings = async () => {
  let settings = await PlatformSetting.findOne({ key: 'global' }).lean();
  if (!settings) {
    settings = (await PlatformSetting.create({ key: 'global' })).toObject();
  }
  return settings;
};

export const updatePlatformSettings = async (adminUser, data, ctx = {}) => {
  const settings = await PlatformSetting.findOneAndUpdate(
    { key: 'global' },
    { $set: { ...data, updatedBy: adminUser._id } },
    { upsert: true, new: true, runValidators: true }
  );

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'platform_settings_updated',
    targetCollection: 'platformsettings',
    targetId: settings._id,
    ipAddress: ctx.ipAddress,
    userAgent: ctx.userAgent,
  });

  return settings;
};
