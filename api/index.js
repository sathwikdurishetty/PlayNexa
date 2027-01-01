import { connectDatabase } from '../backend/src/config/db.js';
import { createApp } from '../backend/src/app.js';

const app = createApp();

/**
 * Vercel Serverless Function handler for PlayNexa Express API.
 * Ensures a cached MongoDB Atlas connection is active before passing
 * the raw Node IncomingMessage stream into Express (preserving Cashfree req.rawBody).
 */
export default async function handler(req, res) {
  await connectDatabase({ requireUri: true });
  return app(req, res);
}
