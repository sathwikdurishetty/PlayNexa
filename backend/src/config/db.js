import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const LOOPBACK_DNS = new Set(['127.0.0.1', '::1']);
let listenersAttached = false;

const getConnectionCache = () => {
  if (!globalThis.__playnexaMongoCache) {
    globalThis.__playnexaMongoCache = {
      conn: null,
      promise: null,
      uri: null,
      reconciled: false,
    };
  }
  return globalThis.__playnexaMongoCache;
};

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

  const uri = (uriOverride ?? process.env.MONGODB_URI ?? env.MONGODB_URI ?? '').trim();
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

  const cache = getConnectionCache();

  if (mongoose.connection.readyState === 1 && cache.conn && cache.uri === uri) {
    return cache.conn;
  }

  if (cache.promise && cache.uri === uri) {
    return cache.promise;
  }

  mongoose.set('strictQuery', true);
  attachConnectionListeners();
  ensureAtlasSrvDns(uri);

  const isServerless = Boolean(process.env.VERCEL);
  const maxPoolSize = isServerless ? 10 : 20;

  cache.uri = uri;
  cache.promise = mongoose
    .connect(uri, {
      maxPoolSize,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    })
    .then(async (connection) => {
      if (connection.connection.db && !cache.reconciled) {
        await connection.connection.db.admin().ping();
        await reconcileLegacyPaymentIndexes(connection.connection.db);
        cache.reconciled = true;
      }

      cache.conn = connection;
      logger.info('MongoDB connected', {
        host: connection.connection.host,
        dbName: connection.connection.name,
        maxPoolSize,
      });
      return connection;
    })
    .catch((err) => {
      cache.conn = null;
      cache.promise = null;
      cache.uri = null;
      throw err;
    });

  return cache.promise;
};

export const disconnectDatabase = async () => {
  const cache = getConnectionCache();
  cache.conn = null;
  cache.promise = null;
  cache.uri = null;
  cache.reconciled = false;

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
