import mongoose from 'mongoose';

const isTransientMongoError = (err) => {
  if (!err) return false;
  if (err.code === 11000 || err.code === 112) return true; // Duplicate insert race / WriteConflict
  if (typeof err.hasErrorLabel === 'function') {
    return (
      err.hasErrorLabel('TransientTransactionError') ||
      err.hasErrorLabel('UnknownTransactionCommitResult')
    );
  }
  return false;
};

export const runWithTransactionRetry = async (workFn, maxRetries = 4) => {
  let attempt = 0;
  while (true) {
    attempt += 1;
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await workFn(session);
      });
      return result;
    } catch (error) {
      if (isTransientMongoError(error) && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 25 * attempt));
        continue;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }
};
