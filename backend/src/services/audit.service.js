import { AuditLog } from '../models/AuditLog.model.js';
import { logger, redactSensitive } from '../utils/logger.js';

export const recordAudit = async ({
  actorId = null,
  actorRole = 'system',
  action,
  targetCollection = null,
  targetId = null,
  ipAddress = '',
  userAgent = '',
  metadata = null,
}) => {
  try {
    await AuditLog.create({
      actorId,
      actorRole,
      action,
      targetCollection,
      targetId: targetId ? String(targetId) : null,
      ipAddress: ipAddress || '',
      userAgent: (userAgent || '').slice(0, 300),
      metadata: metadata ? redactSensitive(metadata) : null,
    });
  } catch (error) {
    // Audit write failure should be logged but never leak secrets
    logger.error('Failed to persist audit log', { action, error });
  }
};
