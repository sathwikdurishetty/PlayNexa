import mongoose from 'mongoose';
import { User } from '../models/User.model.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAudit } from './audit.service.js';

export const getUserProfile = async (userId) => {
  const query = User.findById(userId);
  if (mongoose.modelNames().includes('SportsCategory')) {
    query.populate('favouriteCategoryIds', 'name slug');
  }
  const user = await query;
  if (!user) {
    throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
  }
  return user.toJSON();
};

export const updateUserProfile = async (userId, updates, context = {}) => {
  const allowedUpdates = {};
  if (updates.fullName !== undefined) allowedUpdates.fullName = updates.fullName.trim();
  if (updates.phone !== undefined) allowedUpdates.phone = updates.phone ? updates.phone.trim() : null;
  if (updates.favouriteCategoryIds !== undefined) {
    allowedUpdates.favouriteCategoryIds = updates.favouriteCategoryIds;
  }
  if (updates.preferences !== undefined) {
    allowedUpdates.preferences = {
      city: updates.preferences.city ?? '',
      maxBudgetPaise: updates.preferences.maxBudgetPaise ?? null,
      preferredSports: updates.preferences.preferredSports ?? [],
    };
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: allowedUpdates },
    { new: true, runValidators: true }
  );

  if (!updated) {
    throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
  }

  await recordAudit({
    actorId: userId,
    actorRole: updated.role,
    action: 'profile_updated',
    targetCollection: 'users',
    targetId: userId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return updated.toJSON();
};

export const getSavedFacilities = async (userId) => {
  const user = await User.findById(userId)
    .populate('savedFacilityIds', 'name slug address ratingSummary images amenities')
    .lean();
  if (!user) throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
  return user.savedFacilityIds || [];
};

export const toggleSavedFacility = async (userId, facilityId, save = true) => {
  if (!mongoose.Types.ObjectId.isValid(facilityId)) {
    throw ApiError.badRequest('Invalid facility ID', null, 'INVALID_FACILITY_ID');
  }
  const op = save ? { $addToSet: { savedFacilityIds: facilityId } } : { $pull: { savedFacilityIds: facilityId } };
  const user = await User.findByIdAndUpdate(userId, op, { new: true })
    .populate('savedFacilityIds', 'name slug address ratingSummary images amenities')
    .lean();
  if (!user) throw ApiError.notFound('User not found', 'USER_NOT_FOUND');
  return user.savedFacilityIds || [];
};
