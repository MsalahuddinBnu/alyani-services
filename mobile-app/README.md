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
NestJS API at `NEXT_PUBLIC_API_URL` (default `http://localhost:3000` in
development and `/api` in production). The production Next.js app exposes the
backend through its same-origin `/api/*` route. On a physical Android device,
set the API URL to a host reachable from the device and allow the app origin in
backend CORS.

Sign in as a customer or provider with a provisioned phone number and the
development OTP `123456`. Provider online status requires admin-approved KYC.
The app displays CNIC verification separately; police verification is not
currently recorded by the backend and is never represented as completed.
