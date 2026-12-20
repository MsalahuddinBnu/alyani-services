import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';

if (process.env.NODE_ENV !== 'development') {
  throw new Error('The admin seed helper only runs with NODE_ENV=development.');
}

const [phone, ...nameParts] = process.argv.slice(2);
const fullName = nameParts.join(' ').trim();
if (!phone || !/^\+?[1-9]\d{6,14}$/.test(phone) || !fullName) {
  throw new Error(
    'Usage: npm run seed:admin -- <E.164-phone> <full-name>',
  );
}

const envPath = resolve(import.meta.dirname, '../../.env');
const envContents = await readFile(envPath, 'utf8');
const databaseUrl = envContents
  .split(/\r?\n/)
  .find((line) => line.startsWith('DATABASE_URL='))
  ?.slice('DATABASE_URL='.length);
if (!databaseUrl) {
  throw new Error('DATABASE_URL is missing from the repository-root .env file.');
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
});

try {
  await pool.query(
    `INSERT INTO public.users (phone, full_name, role, is_active)
     VALUES ($1, $2, 'admin', TRUE)
     ON CONFLICT (phone) DO UPDATE
       SET full_name = EXCLUDED.full_name,
           role = 'admin',
           is_active = TRUE`,
    [phone, fullName],
  );
  console.log('Admin account provisioned. Sign in with the development OTP.');
} finally {
  await pool.end();
}
