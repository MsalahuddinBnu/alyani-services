# Alyani Services Backend

NestJS API for Alyani Services.

## Configuration

The API reads `DATABASE_URL` from the repository-root `.env` file. Keep that file
untracked; the connection pool uses TLS with certificate verification disabled
for compatibility with the Supabase session pooler.

Set `DATABASE_URL`, `JWT_SECRET`, and `GOOGLE_CLIENT_ID` in the backend
environment. `GOOGLE_CLIENT_ID` must match the mobile app's
`NEXT_PUBLIC_GOOGLE_CLIENT_ID`. NestJS verifies Google ID tokens before issuing
customer/provider sessions. Configure `VAPID_PUBLIC_KEY` and
`VAPID_PRIVATE_KEY` (and optionally `VAPID_SUBJECT`) to enable background Web
Push; successful notification requests await delivery attempts for all active
subscriptions before returning.

The mobile app's `/auth/dev-login` fallback is available only when
`DEV_AUTH_BYPASS=true` and `NODE_ENV` is not `production`. Admin accounts keep
the admin-only OTP flow; OTP endpoints reject customer/provider requests.
Configure real admin OTP delivery before enabling admin OTP in production.

Apply `infra/migrations/001_initial_schema.sql` through
`infra/migrations/011_kyc_notification_types.sql` in order before deploying
this version. Migration 010 adds notification types and timestamps, idempotent
message-linked notifications, and delivered/seen chat receipts without removing
the legacy notification fields. Migration 011 adds KYC approval/rejection
notification types.

Deploy `admin-web` and `mobile-app` as independent Next.js frontends. Set
`NEXT_PUBLIC_API_URL` in each frontend's environment to the full deployed
backend base URL. Both frontends call the API directly and do not bundle or
proxy backend source. Set `ALLOWED_ORIGINS` to a comma-separated list of the
frontend origins permitted to call the backend.

The included `backend/vercel.json` remains available for an optional standalone
backend deployment. Its `OPTIONS` preflight requests are handled by the CORS
middleware.

## Development

Run these commands from `backend/`:

```powershell
npm install
npm run start:dev
```

The API listens on port 3000 by default. `GET /health` checks the database
connection and reports the current time and service-category count. In
development (`npm start` or `npm run start:dev`), the admin OTP flow uses the
fixed test OTP `123456`. Customer/provider OTP requests are rejected and those
roles must use Google sign-in. The root `.env` must also contain a private
`JWT_SECRET`.

`POST /auth/google` verifies an ID token and returns a JWT. Providers submit
their onboarding details to `POST /providers/onboarding`; the backend saves
their profile and CNIC number and queues a pending KYC record for admin review.
Providers cannot go online until the admin approves that record.
`GET /providers/nearby` searches verified, online providers using PostGIS.
Booking, wallet, admin, chat, and KYC routes require a JWT. Only admin accounts
can update service commission/visit-fee settings, global or per-provider
commission limits, or review KYC.

Authenticated notification endpoints include `GET /notifications`,
`GET /notifications/unread-count`, `PATCH /notifications/:id/read`, and
`PATCH /notifications/bookings/:bookingId/read`. Chat clients can read the
authoritative unread-message count at `GET /chat/unread-count`; `GET
/bookings/:bookingId/messages` records delivery after an authorized fetch, and
`POST /bookings/:bookingId/messages/seen` records incoming messages as seen
only while the participant is viewing that conversation.

The mobile client reads every service category from `GET /categories`, provider jobs
from `GET /bookings/available`, and a participant's own bookings from
`GET /bookings/mine`. Provider dashboards can read their status at
`GET /providers/me`. CORS allows the local admin and mobile web apps at ports
3001 and 3002.

Use the development-only helper to provision an admin phone before signing in
with the development OTP:

```powershell
npm run seed:admin -- +923001234567 "Alyani Admin"
```

When a provider accepts a fixed-visit request, the category commission is
calculated from the customer's offered amount and added to the provider's
commission ledger immediately. Accepted bids use the provider's bid amount.
Zero/quote requests use the global flat lead fee. Each accepted request also
increments `picked_customers_count`; reaching either the effective unpaid-PKR
limit or picked-count limit suspends the provider from accepting new requests.
Global limits can be disabled, and provider overrides inherit global limits
when left unset.

Admins record provider payments through the wallet settlement flow. Settlement
does not automatically unblock the provider: an admin must explicitly unblock
the provider after the outstanding balance is zero. Unblocking resets the
picked-customer count and leaves the provider offline until they go online again.

## Checks

```powershell
npm test
npm run test:e2e
npm run test:integration
npm run build
```

The integration test uses the root `.env` and the Supabase database. It creates
temporary test users and removes them when the test finishes.
