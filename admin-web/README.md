# Alyani Services Admin Web

The Next.js App Router dashboard for the Alyani Services operations team. It
uses the dark navy and neon teal brand palette and calls the NestJS API directly.

## Local setup

All commands and dependencies are intended to stay on the D: workspace:

```powershell
Set-Location "D:\Alyani services\backend"
npm run seed:admin -- <your-admin-phone> "Alyani Admin"
npm run start:dev
```

In another terminal:

```powershell
Set-Location "D:\Alyani services\admin-web"
Copy-Item .env.example .env.local
# Set NEXT_PUBLIC_API_URL=http://localhost:3000 in .env.local if not already set.
# Optionally set NEXT_PUBLIC_DEV_ADMIN_PHONE to the seeded phone.
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). The backend must be running
on port 3000. Use the same phone passed to `seed:admin`; development OTP is
`123456`. The quick-login button requests and verifies that OTP for the entered
phone (or `NEXT_PUBLIC_DEV_ADMIN_PHONE`). It does not create or promote admin
accounts.

The dashboard provides pending KYC review (including provider city and selected
service category), all service-category commission/base-fee settings, global
and per-provider unpaid commission limits (PKR and picked-customer count),
flat lead-fee settings, provider lock controls, and wallet settlement/unblock
actions. Providers are blocked from accepting requests when either enabled
limit is reached. Record payment first; the separate admin unblock action
requires a zero balance and resets the picked-customer count.
The dashboard calls the NestJS API directly from the browser; it does not host
or bundle the backend. For Vercel, set `NEXT_PUBLIC_API_URL` to the deployed
backend's base URL (for example, `https://api.example.com`) in the admin-web
project's environment variables and redeploy. The backend must allow the
admin-web origin through its `ALLOWED_ORIGINS` setting; it already allows
`http://localhost:3001` for local development.
