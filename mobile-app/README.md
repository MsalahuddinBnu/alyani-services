# Alyani Services Mobile PWA

Nationwide mobile-first customer and provider experience. The app
uses Next.js App Router, Tailwind CSS, a web app manifest, and a small service
worker for installability and offline app-shell fallback.

## Run locally

```powershell
Set-Location "D:\Alyani services\mobile-app"
Copy-Item .env.example .env.local
npm run dev
```

The app runs at [http://localhost:3002](http://localhost:3002) and calls the
NestJS API at `NEXT_PUBLIC_API_URL`. Copying `.env.example` sets the local API
to `http://localhost:3000`; when the variable is missing, the app defaults to
`https://alyani-backend.vercel.app/api`. You can override it in the mobile
app's Vercel environment; the frontend does not bundle or proxy the backend.
On a physical Android device, set the API URL to a host reachable from the
device and allow the app origin in backend CORS.

Set `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in `.env.local` to the Google OAuth web
client ID. Set the same value as `GOOGLE_CLIENT_ID` in the backend environment;
Google sign-in ID tokens are verified by NestJS before a session is issued.
Configure the mobile app's deployed origin as an authorized JavaScript origin
for that OAuth client.

Customers and providers sign in with Google. New providers must submit their
full name, phone, city, one of the service categories, and 13-digit CNIC number.
The backend records the application as pending; providers stay offline until
Admin approves the KYC in admin-web. No CNIC photo is requested or stored.

For local development only, set `DEV_AUTH_BYPASS=true` in the backend
environment to expose the quick dev login button. The backend disables that
bypass when `NODE_ENV=production`. The development fallback uses fixed
`dev-customer@alyani.invalid` and `dev-provider@alyani.invalid` accounts.

Providers see the customer's location and calculated distance on available
requests. Accepting a request opens Google Maps directions when available; the
active booking retains a navigation link if the browser blocks the initial map
launch. Acceptance immediately records commission and increments the provider's
picked-customer count. Providers who reach an enabled commission limit must
settle their balance and wait for an admin to explicitly unblock them.

Apply `infra/migrations/005_provider_onboarding.sql`,
`infra/migrations/006_commission_enforcement.sql`, and
`infra/migrations/007_activate_service_categories.sql` before deploying the
new backend and mobile app versions. The category migration ensures all 17
categories are active, so they remain bookable even when no providers are nearby.
