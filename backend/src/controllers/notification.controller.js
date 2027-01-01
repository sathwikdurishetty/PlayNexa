import { ApiResponse } from '../utils/ApiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as notificationService from '../services/notification.service.js';

export const getMyNotifications = asyncHandler(async (req, res) => {
  const result = await notificationService.listUserNotifications(req.auth.userId, {
    unreadOnly: req.query.unreadOnly === 'true',
    limit: req.query.limit,
  });
  return ApiResponse.ok(res, result, 'Notifications retrieved');
});

export const markAsRead = asyncHandler(async (req, res) => {
  const notification = await notificationService.markNotificationRead(req.auth.userId, req.params.id);
  if (!notification) {
    throw ApiError.notFound('Notification not found', 'NOTIFICATION_NOT_FOUND');
  }
  return ApiResponse.ok(res, { notification }, 'Notification marked as read');
});

export const markAllRead = asyncHandler(async (req, res) => {
  await notificationService.markAllNotificationsRead(req.auth.userId);
  return ApiResponse.ok(res, null, 'All notifications marked as read');
});
