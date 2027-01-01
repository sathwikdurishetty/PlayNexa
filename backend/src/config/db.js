import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const LOOPBACK_DNS = new Set(['127.0.0.1', '::1']);
let listenersAttached = false;

const ensureAtlasSrvDns = (uri) => {
  if (!uri.startsWith('mongodb+srv://')) return;
  const currentServers = dns.getServers();
  if (!currentServers.length || currentServers.every((ip) => LOOPBACK_DNS.has(ip))) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    logger.info('Configured public DNS fallback for MongoDB Atlas SRV lookup');
  }
};

const READY_STATE_LABELS = Object.freeze({
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
});

const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error', { message: err?.message || 'Database error' });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB connection disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB connection re-established');
  });
};

const reconcileLegacyPaymentIndexes = async (db) => {
  try {
    const collections = await db.listCollections({ name: 'payments' }).toArray();
    if (!collections.length) return;
    const paymentsCol = db.collection('payments');
    const indexes = await paymentsCol.indexes();
    const legacyRazorpayOrderIdx = indexes.find(
      (idx) => idx.name === 'razorpayOrderId_1' && idx.unique && !idx.sparse && !idx.partialFilterExpression
    );
    if (legacyRazorpayOrderIdx) {
      await paymentsCol.dropIndex('razorpayOrderId_1');
      await paymentsCol.createIndex(
        { razorpayOrderId: 1 },
        { unique: true, sparse: true, background: true }
      );
      logger.info('Migrated legacy non-sparse razorpayOrderId_1 index to sparse unique');
    }
  } catch (err) {
    logger.warn('Payment index reconciliation check skipped', { message: err?.message });
  }
};

export const connectDatabase = async (uriOrOptions = undefined, options = {}) => {
  const opts =
    typeof uriOrOptions === 'object' && uriOrOptions !== null ? uriOrOptions : options;
  const uriOverride = typeof uriOrOptions === 'string' ? uriOrOptions : undefined;
  const requireUri = Boolean(opts.requireUri || env.isProduction);

  const uri = (uriOverride ?? env.MONGODB_URI ?? '').trim();
  if (!uri) {
    if (requireUri) {
      throw new Error(
        'MONGODB_URI is required to connect to persistent MongoDB Atlas. Set MONGODB_URI in playnexa/.env.'
      );
    }
    logger.warn('MONGODB_URI is not configured; database connection skipped');
    return null;
  }

  if (uri.includes('<username>') || uri.includes('<password>') || uri.includes('<cluster>')) {
    throw new Error('MONGODB_URI contains template placeholders; configure a real MongoDB Atlas URI in .env');
  }

  mongoose.set('strictQuery', true);
  attachConnectionListeners();
  ensureAtlasSrvDns(uri);

  const connection = await mongoose.connect(uri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });

  // Verify database responds before accepting traffic
  if (connection.connection.db) {
    await connection.connection.db.admin().ping();
    await reconcileLegacyPaymentIndexes(connection.connection.db);
  }

  logger.info('MongoDB connected', {
    host: connection.connection.host,
    dbName: connection.connection.name,
  });

  return connection;
};

export const disconnectDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected');
  }
};

export const getDatabaseStatus = () => {
  const readyState = mongoose.connection.readyState;
  return {
    state: READY_STATE_LABELS[readyState] || 'unknown',
    readyState,
    dbName: mongoose.connection.name || null,
  };
};
