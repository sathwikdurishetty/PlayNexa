import { Resource } from '../models/Resource.model.js';
import { Facility } from '../models/Facility.model.js';
import { Activity } from '../models/Activity.model.js';
import { SlotAllocation } from '../models/SlotAllocation.model.js';
import { FACILITY_APPROVAL_STATUS } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import {
  buildSlotKeysForRange,
  computeSlotUnitPricePaise,
  parseUtcDateStart,
  toSlotKey,
} from '../utils/time.util.js';
import { releaseExpiredHolds } from './booking.service.js';

export const getResourceAvailability = async ({ resourceId, dateStr }) => {
  const dayStart = parseUtcDateStart(dateStr);
  if (!dayStart) {
    throw ApiError.badRequest('Date must be in YYYY-MM-DD format', null, 'INVALID_DATE');
  }

  await releaseExpiredHolds();

  const resource = await Resource.findOne({ _id: resourceId, isActive: true }).lean();
  if (!resource) {
    throw ApiError.notFound('Resource not found', 'RESOURCE_NOT_FOUND');
  }

  const [facility, activity] = await Promise.all([
    Facility.findOne({
      _id: resource.facilityId,
      approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
      isActive: true,
    }).lean(),
    Activity.findOne({ _id: resource.activityId, isActive: true }).lean(),
  ]);

  if (!facility || !activity) {
    throw ApiError.notFound('Resource venue or activity is currently unavailable', 'RESOURCE_UNAVAILABLE');
  }

  const dayOfWeek = dayStart.getUTCDay();
  const opHour = (facility.operatingHours || []).find((h) => h.dayOfWeek === dayOfWeek);

  if (!opHour || opHour.isClosed || resource.maintenanceStatus === 'maintenance') {
    return {
      date: dateStr,
      resourceId: resource._id,
      bookingModel: activity.bookingModel,
      capacity: resource.capacity,
      slotDurationMinutes: resource.slotDurationMinutes,
      slots: [],
    };
  }

  const openMs = dayStart.getTime() + opHour.openMinute * 60 * 1000;
  const closeMs = dayStart.getTime() + opHour.closeMinute * 60 * 1000;
  const stepMs = resource.slotDurationMinutes * 60 * 1000;
  const nowMs = Date.now();

  const candidateSlots = [];
  for (let cursor = openMs; cursor + stepMs <= closeMs; cursor += stepMs) {
    const startAt = new Date(cursor);
    const endAt = new Date(cursor + stepMs);
    candidateSlots.push({
      startAt,
      endAt,
      slotKey: toSlotKey(startAt),
    });
  }

  const slotKeys = candidateSlots.map((s) => s.slotKey);
  const allocations = await SlotAllocation.find({
    resourceId: resource._id,
    slotKey: { $in: slotKeys },
  }).lean();
  const allocMap = new Map(allocations.map((a) => [a.slotKey, a]));

  const slots = candidateSlots.map((slot) => {
    const alloc = allocMap.get(slot.slotKey);
    const bookedUnits = alloc ? alloc.bookedUnits : 0;
    const remainingCapacity = Math.max(resource.capacity - bookedUnits, 0);

    const inMaintenance = (resource.maintenanceWindows || []).some((w) => {
      const wStart = new Date(w.startAt).getTime();
      const wEnd = new Date(w.endAt).getTime();
      return slot.startAt.getTime() < wEnd && slot.endAt.getTime() > wStart;
    });

    const isPast = slot.startAt.getTime() <= nowMs;
    const isAvailable = !isPast && !inMaintenance && remainingCapacity > 0;

    return {
      slotKey: slot.slotKey,
      startAt: slot.startAt.toISOString(),
      endAt: slot.endAt.toISOString(),
      label: `${slot.startAt.toISOString().slice(11, 16)} - ${slot.endAt.toISOString().slice(11, 16)} UTC`,
      maxCapacity: resource.capacity,
      bookedUnits,
      remainingCapacity,
      isAvailable,
      inMaintenance,
      unitPricePaise: computeSlotUnitPricePaise({ resource, slotStartAt: slot.startAt }),
    };
  });

  return {
    date: dateStr,
    resourceId: resource._id,
    resourceName: resource.name,
    bookingModel: activity.bookingModel,
    unitType: resource.pricing.unitType,
    capacity: resource.capacity,
    slotDurationMinutes: resource.slotDurationMinutes,
    allowedDurations: resource.allowedDurations,
    slots,
  };
};

export const assertRangeMatchesOperatingHours = ({ facility, resource, startAt, endAt }) => {
  const start = new Date(startAt);
  const end = new Date(endAt);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw ApiError.badRequest('Invalid booking start/end time range', null, 'INVALID_TIME_RANGE');
  }

  if (start.getTime() <= Date.now()) {
    throw ApiError.badRequest('Cannot book a time slot in the past', null, 'PAST_TIME_SLOT');
  }

  const slotKeys = buildSlotKeysForRange(start, end, resource.slotDurationMinutes);
  if (!slotKeys.length) {
    throw ApiError.badRequest('Booking duration must align with resource slot length', null, 'INVALID_DURATION');
  }

  const dayOfWeek = start.getUTCDay();
  const opHour = (facility.operatingHours || []).find((h) => h.dayOfWeek === dayOfWeek);
  if (!opHour || opHour.isClosed) {
    throw ApiError.badRequest('Facility is closed on the selected day', null, 'FACILITY_CLOSED');
  }

  const startMinute = start.getUTCHours() * 60 + start.getUTCMinutes();
  const endMinuteRaw = end.getUTCHours() * 60 + end.getUTCMinutes();
  const endMinute = endMinuteRaw === 0 && end.getUTCDate() !== start.getUTCDate() ? 1440 : endMinuteRaw;

  if (startMinute < opHour.openMinute || endMinute > opHour.closeMinute) {
    throw ApiError.badRequest('Selected time is outside facility operating hours', null, 'OUTSIDE_HOURS');
  }

  const inMaintenance = (resource.maintenanceWindows || []).some((w) => {
    const wStart = new Date(w.startAt).getTime();
    const wEnd = new Date(w.endAt).getTime();
    return start.getTime() < wEnd && end.getTime() > wStart;
  });

  if (resource.maintenanceStatus === 'maintenance' || inMaintenance) {
    throw ApiError.conflict('Resource is under maintenance during the requested window', null, 'UNDER_MAINTENANCE');
  }

  return slotKeys;
};
