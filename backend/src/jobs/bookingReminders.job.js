import { Booking } from '../models/Booking.model.js';
import { UserMembership } from '../models/UserMembership.model.js';
import { BOOKING_STATUS } from '../config/constants.js';
import { dispatchNotification } from '../services/notification.service.js';
import { retryPendingConfirmationEmails } from '../services/bookingEmail.service.js';
import { logger } from '../utils/logger.js';

export const runNotificationReminders = async () => {
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 3600 * 1000);
  const in72Hours = new Date(now.getTime() + 72 * 3600 * 1000);

  const [upcomingBookings, expiringMemberships] = await Promise.all([
    Booking.find({
      status: BOOKING_STATUS.CONFIRMED,
      startAt: { $gte: now, $lte: in24Hours },
    })
      .populate('facilityId', 'name')
      .limit(50)
      .lean(),
    UserMembership.find({
      status: 'active',
      expiresAt: { $gte: now, $lte: in72Hours },
    })
      .populate('planId', 'name')
      .limit(50)
      .lean(),
  ]);

  let sentCount = 0;
  for (const b of upcomingBookings) {
    await dispatchNotification({
      userId: b.customerId,
      type: 'booking_reminder',
      channel: 'in_app',
      title: `Upcoming Session · ${b.bookingReference}`,
      message: `Reminder: Your session at ${b.facilityId?.name || 'PlayNexa'} begins within 24 hours.`,
      metadata: { bookingId: b._id },
    });
    sentCount += 1;
  }

  for (const m of expiringMemberships) {
    await dispatchNotification({
      userId: m.customerId,
      type: 'membership_expiry',
      channel: 'in_app',
      title: 'Membership Expiring Soon',
      message: `Your ${m.planId?.name || 'PlayNexa'} membership expires within 3 days.`,
      metadata: { membershipId: m._id },
    });
    sentCount += 1;
  }

  try {
    sentCount += await retryPendingConfirmationEmails();
  } catch (err) {
    logger.error('Failed retrying confirmation emails in job', { error: err });
  }

  return sentCount;
};

let reminderTimer = null;

export const startBookingRemindersJob = (intervalMs = 60 * 60 * 1000) => {
  if (reminderTimer) return reminderTimer;
  reminderTimer = setInterval(async () => {
    try {
      await runNotificationReminders();
    } catch (error) {
      logger.error('Failed running bookingReminders job', { error });
    }
  }, intervalMs);
  reminderTimer.unref();
  return reminderTimer;
};

export const stopBookingRemindersJob = () => {
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }
};
