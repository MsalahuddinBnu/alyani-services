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
# Optionally set NEXT_PUBLIC_DEV_ADMIN_PHONE in .env.local to the seeded phone.
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). The backend must be running
on port 3000. Use the same phone passed to `seed:admin`; development OTP is
`123456`. The quick-login button requests and verifies that OTP for the entered
phone (or `NEXT_PUBLIC_DEV_ADMIN_PHONE`). It does not create or promote admin
accounts.

The dashboard provides pending KYC review, category commission/base-fee editing,
provider credit-limit and lock controls, and admin-recorded wallet settlements.
The backend restricts these routes to authenticated admin users and enables
CORS for `http://localhost:3001`.
