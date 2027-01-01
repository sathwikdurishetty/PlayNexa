import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.model.js';
import { logger } from '../utils/logger.js';
import { recordAudit } from '../services/audit.service.js';

export const provisionSuperAdmin = async ({ fullName, email, password }) => {
  if (!email || !password || password.length < 10) {
    throw new Error('SUPER_ADMIN_EMAIL and a >= 10 char SUPER_ADMIN_PASSWORD are required');
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail });

  if (existing) {
    if (existing.role !== ROLES.SUPER_ADMIN) {
      throw new Error(`Email ${normalizedEmail} belongs to a non-admin account`);
    }
    return { created: false, admin: existing.toJSON() };
  }

  const passwordHash = await User.hashPassword(password);
  const admin = await User.create({
    fullName: fullName || 'PlayNexa Super Admin',
    email: normalizedEmail,
    passwordHash,
    role: ROLES.SUPER_ADMIN,
    isEmailVerified: true,
    isActive: true,
  });

  await recordAudit({
    actorId: admin._id,
    actorRole: ROLES.SUPER_ADMIN,
    action: 'super_admin_provisioned',
    targetCollection: 'users',
    targetId: admin._id,
  });

  return { created: true, admin: admin.toJSON() };
};

// Allow standalone CLI execution: `npm run seed:admin`
const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/scripts/seedAdmin.js');

if (isDirectRun) {
  (async () => {
    try {
      await connectDatabase({ requireUri: true });
      const result = await provisionSuperAdmin({
        fullName: process.env.SUPER_ADMIN_NAME || 'PlayNexa Super Admin',
        email: process.env.SUPER_ADMIN_EMAIL,
        password: process.env.SUPER_ADMIN_PASSWORD,
      });
      logger.info(result.created ? 'Super Admin created' : 'Super Admin already exists', {
        email: result.admin.email,
      });
    } catch (err) {
      logger.error('Super Admin provisioning failed', { error: err });
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  })();
}
