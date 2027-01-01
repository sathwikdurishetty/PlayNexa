# PlayNexa

**One Platform. Every Sport. Every Experience.**

PlayNexa is a commercial-grade, AI-powered multi-sport and recreational activity booking ecosystem built from scratch with Node.js, Express.js, MongoDB Atlas (Mongoose), Google Gemini AI, Cashfree Payments, QR verification, Nodemailer, and a Skyline-inspired React/TypeScript frontend.

## Core Capabilities
- **Multi-Sport & Flexible Booking Engine:** Supports exclusive time slots (box cricket, basketball, badminton, simulators), capacity-based sessions (go-karting, swimming), participant-based turfs, and configurable durations with MongoDB ACID transactions + `SlotAllocation` concurrency locking.
- **Two Initial Portals (Extensible Role Model):** Customer portal and Super Admin governance console (with `User.role` & `assignedFacilityIds` designed for future facility-manager & staff portals).
- **PlayNexa AI (Google Gemini):** Natural-language customer discovery, explainable recommendations, and Super Admin BI analytics via whitelisted backend tool calling + deterministic fallback.
- **Cashfree Payments & Refunds:** Server-side order creation (`cashfree-pg`), Cashfree Hosted Checkout SDK v3, server-to-server order/payment verification, Base64 HMAC-SHA256 webhook deduplication, and admin refund processing.
- **QR Credentials & Check-In:** Non-PII HMAC-signed QR passes rendered with `qrcode` and validated once at venue check-in.
- **Memberships & Notifications:** Facility membership tiers (`basic`, `silver`, `gold`, `premium`) with automatic checkout discounts, Nodemailer email/OTP, and in-app notification feeds.

## Setup & Running Locally

1. **Install dependencies:**
   ```bash
   cd playnexa
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set `MONGODB_URI`, JWT/QR secrets, `GEMINI_API_KEY`, `CASHFREE_*`, `GOOGLE_*`, and `SMTP_*`.
3. **Provision initial Super Admin & sample catalog (requires `MONGODB_URI`):**
   ```bash
   npm run seed:admin
   npm run seed:catalog
   ```
4. **Start the server:**
   ```bash
   npm run dev
   ```
   - Customer Home: `http://localhost:5000/`
   - Customer Login: `http://localhost:5000/pages/login.html`
   - Super Admin Login: `http://localhost:5000/pages/admin-login.html`
   - Health Endpoint: `http://localhost:5000/api/health`

## Testing

Run the full Jest + Supertest unit and integration test suite (`mongodb-memory-server` replica set):
```bash
npm test
```

## Documentation
- [PROGRESS.md](PROGRESS.md) — Phase-by-phase completion log and verified test results.
- [docs/SECURITY_AND_DEPLOYMENT.md](docs/SECURITY_AND_DEPLOYMENT.md) — Security controls, MongoDB backup/recovery plan, and production checklist.
