import { Notification } from '../models/Notification.model.js';
import { sendEmail } from './email.service.js';

export { sendEmail };

export const dispatchNotification = async ({
  userId,
  email = null,
  type = 'system',
  channel = 'both',
  title,
  message,
  emailSubject = null,
  emailHtml = null,
  metadata = null,
}) => {
  let emailStatus = 'not_applicable';

  if ((channel === 'email' || channel === 'both') && email) {
    const emailRes = await sendEmail({
      to: email,
      subject: emailSubject || title,
      text: message,
      html: emailHtml || `<p>${message}</p>`,
    });
    emailStatus = emailRes.status;
  }

  const notification = await Notification.create({
    userId,
    type,
    channel,
    title,
    message,
    metadata,
    emailStatus,
  });

  return notification;
};

export const listUserNotifications = async (userId, { unreadOnly = false, limit = 25 } = {}) => {
  const filter = { userId };
  if (unreadOnly) filter.isRead = false;

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(Math.min(Number(limit) || 25, 100))
      .lean(),
    Notification.countDocuments({ userId, isRead: false }),
  ]);

  return { notifications, unreadCount };
};

export const markNotificationRead = async (userId, notificationId) => {
  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  ).lean();
  return updated;
};

export const markAllNotificationsRead = async (userId) => {
  await Notification.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { markedAllRead: true };
};
