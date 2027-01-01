# PlayNexa — Security Architecture, Backup & Deployment Guide

## 1. Security Assumptions & Controls
- **Authentication & Sessions:**
  - Passwords hashed with `bcrypt` (cost factor 12); `passwordHash`, `failedLoginAttempts`, and `lockUntil` are excluded by default (`select: false`).
  - Access JWTs (15 min) and Refresh JWTs (7 days) are issued in `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies.
  - Refresh token hashes (`SHA-256`) are tracked in `sessions` with `tokenFamilyId`. Reusing a rotated/revoked refresh token immediately revokes the entire token family.
  - Account lockout activates for 15 minutes after 5 consecutive bad login attempts.
- **Role & Data Isolation:**
  - Initial release strictly separates `customer` and `super_admin` portals. Customer registration hardcodes `role: 'customer'` and rejects `role` parameters via Zod `.strict()`.
  - Super Admin accounts have no public registration endpoint and are provisioned only via `npm run seed:admin`.
  - Customers can read/cancel/pay/view QR only for records matching `customerId === req.user._id`.
- **Injection, Rate Limiting & Headers:**
  - `sanitize.middleware.js` strips `$` operators, dotted keys, and prototype pollution keys (`__proto__`, `constructor`, `prototype`) in-place.
  - `helmet` configures CSP, `X-Content-Type-Options: nosniff`, and removes `X-Powered-By`.
  - Tiered rate limiters protect `/api`, `/api/auth`, OTP endpoints, and `/api/ai`.
  - `logger.js` recursively redacts `password`, `otp`, `token`, `authorization`, `cookie`, `secret`, `client_secret`, and `signature`.
- **Payments & QR Verification:**
  - Booking amounts and membership discounts are computed exclusively on the backend (`booking.service.js`).
  - Cashfree orders and raw-body webhooks are verified via Cashfree server-side APIs and HMAC-SHA256 Base64 signatures (`crypto.timingSafeEqual`) with idempotent event-ID deduplication.
  - QR payloads contain only `{ bid, fid, rid, n, s }` (zero PII) and are single-use protected via `CheckIn` unique indexes.
- **AI Isolation:**
  - `GEMINI_API_KEY` stays strictly on the backend. Gemini interacts only through whitelisted tool functions (`backend/src/ai/tools.js`) and never runs unrestricted MongoDB queries or confirms bookings directly.

## 2. Database Least-Privilege & Backup / Recovery Plan
- **MongoDB Atlas Credentials:**
  - Create a dedicated application database user scoped strictly to the `playnexa` database with `readWrite` privileges (never `atlasAdmin` or cluster-wide root credentials).
  - Restrict Atlas Network Access to known application server IPs / VPC peering.
- **Backup & Recovery:**
  - Enable **MongoDB Atlas Continuous Cloud Backups** with Point-in-Time Recovery (PITR) for the production replica set.
  - Schedule daily snapshots with 30-day retention and test quarterly restore drills into a staging cluster.
  - Never disable Replica Set mode: `SlotAllocation` concurrency locking and `Payment` finalization rely on MongoDB multi-document ACID transactions.

## 3. Production Deployment Checklist
1. Set `NODE_ENV=production` and `COOKIE_SECURE=true` behind HTTPS/TLS termination (e.g., Nginx / Cloud Load Balancer).
2. Generate distinct 64-char random secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `QR_HMAC_SECRET`.
3. Configure `CORS_ORIGINS` and `CLIENT_URL` to exact HTTPS production origins.
4. Set production `MONGODB_URI`, `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_WEBHOOK_SECRET`, `CASHFREE_ENV`, `GEMINI_API_KEY`, `GOOGLE_*`, and `SMTP_*` credentials.
5. Run `npm run seed:admin` once securely to provision the initial Super Admin, and verify `GET /api/health` returns `200` with `database.state === "connected"`.
