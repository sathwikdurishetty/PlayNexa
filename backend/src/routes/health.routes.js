import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';
import { ApiResponse } from '../utils/ApiResponse.js';

const router = Router();

router.get('/', (_req, res) => {
  const db = getDatabaseStatus();
  return ApiResponse.ok(
    res,
    {
      service: env.APP_NAME,
      environment: env.NODE_ENV,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database: db,
    },
    'PlayNexa API is healthy'
  );
});

export default router;
