# Alyani Services Backend

NestJS API for Alyani Services.

## Configuration

The API reads `DATABASE_URL` from the repository-root `.env` file. Keep that file
untracked; the connection pool uses TLS with certificate verification disabled
for compatibility with the Supabase session pooler.

For a single-project Vercel deployment, set the project's Root Directory to
`admin-web`. Its `/api/*` Next.js Route Handler forwards requests to this NestJS
app; the `mobile-app` Next.js app has the same route if deployed separately.
Both apps trace the repository root so the backend code is included. Set
`DATABASE_URL` and `JWT_SECRET` in Vercel. `NEXT_PUBLIC_API_URL` defaults to
`/api` in production; set it to the full API origin plus `/api` only when the
frontend is hosted on a different origin. `ALLOWED_ORIGINS` is optional for
same-origin requests and can be set to a comma-separated list of trusted
origins if cross-origin requests are needed.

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
development (`npm start` or `npm run start:dev`), `POST /auth/request-otp` uses
the fixed test OTP `123456`; SMS delivery must be configured before enabling
OTP login in production. The root `.env` must also contain a private
`JWT_SECRET`.

`POST /auth/verify-otp` returns a JWT. Providers can use it with
`PATCH /providers/status`; `GET /providers/nearby` searches verified, online
providers using PostGIS. Booking, wallet, admin, chat, and KYC routes require a
JWT. Only admin accounts can update service commission/visit-fee settings,
provider credit limits, or review KYC.

The mobile client reads active services from `GET /categories`, provider jobs
from `GET /bookings/available`, and a participant's own bookings from
`GET /bookings/mine`. Provider dashboards can read their status at
`GET /providers/me`. CORS allows the local admin and mobile web apps at ports
3001 and 3002.

Use the development-only helper to provision an admin phone before signing in
with the development OTP:

```powershell
npm run seed:admin -- +923001234567 "Alyani Admin"
```

Customer-offered prices are retained as booking context. Provider quotes and
bids determine the agreed service price; completed bookings add the
category's current admin-configured commission to the provider wallet.

## Checks

```powershell
npm test
npm run test:e2e
npm run test:integration
npm run build
```

The integration test uses the root `.env` and the Supabase database. It creates
temporary test users and removes them when the test finishes.
