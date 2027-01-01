import { env } from '../config/env.js';
import { FACILITY_APPROVAL_STATUS } from '../config/constants.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Facility } from '../models/Facility.model.js';
import { Activity } from '../models/Activity.model.js';
import { ApiError } from '../utils/ApiError.js';

export const listCategories = async ({ includeInactive = false } = {}) => {
  const filter = includeInactive ? {} : { isActive: true };

  // In non-test marketplace mode, expose only sports available across active Hyderabad venues
  if (!includeInactive && !env.isTest) {
    const hydFacilityIds = await Facility.distinct('_id', {
      approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
      isActive: true,
      'address.city': { $regex: '^hyderabad$', $options: 'i' },
    });
    if (hydFacilityIds.length > 0) {
      const activeCatIds = await Activity.distinct('categoryId', {
        facilityId: { $in: hydFacilityIds },
        isActive: true,
      });
      filter._id = { $in: activeCatIds };
    } else {
      return [];
    }
  }

  return SportsCategory.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
};

export const getCategoryBySlugOrId = async (slugOrId) => {
  const isObjectId = /^[a-fA-F0-9]{24}$/.test(slugOrId);
  const query = isObjectId ? { _id: slugOrId } : { slug: slugOrId.toLowerCase() };
  const category = await SportsCategory.findOne(query).lean();
  if (!category) {
    throw ApiError.notFound('Sports category not found', 'CATEGORY_NOT_FOUND');
  }
  return category;
};
