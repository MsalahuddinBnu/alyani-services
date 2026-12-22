import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomInt } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import type { QueryResultRow } from 'pg';
import { AppModule } from '../src/app.module.js';
import { DatabaseService } from '../src/database/database.service.js';

interface AuthResponse {
  access_token: string;
  user: {
    id: string;
    role: 'customer' | 'provider';
  };
}

interface CategoryRow extends QueryResultRow {
  id: number;
}

describe('Smart provider discovery, broadcast isolation, and atomic acceptance (integration)', () => {
  let app: INestApplication<App> | undefined;
  let createdProviderIds: string[] = [];
  let createdUserIds: string[] = [];
  let createdBookingIds: string[] = [];

  beforeEach(async () => {
    createdProviderIds = [];
    createdUserIds = [];
    createdBookingIds = [];

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    if (!app) return;
    try {
      const database = app.get(DatabaseService);
      for (const bookingId of createdBookingIds) {
        await database.query(
          'DELETE FROM public.wallet_ledger WHERE booking_id = $1',
          [bookingId],
        );
        await database.query(
          'DELETE FROM public.notifications WHERE booking_id = $1',
          [bookingId],
        );
        await database.query('DELETE FROM public.bookings WHERE id = $1', [
          bookingId,
        ]);
      }
      for (const providerId of createdProviderIds) {
        await database.query(
          'DELETE FROM public.provider_services WHERE provider_id = $1',
          [providerId],
        );
        await database.query(
          'DELETE FROM public.provider_profiles WHERE user_id = $1',
          [providerId],
        );
      }
      for (const userId of createdUserIds) {
        await database.query(
          'DELETE FROM public.auth_sessions WHERE user_id = $1',
          [userId],
        );
        await database.query('DELETE FROM public.users WHERE id = $1', [userId]);
      }
    } finally {
      await app.close();
    }
  });

  it('discovers providers by city fallback, isolates category broadcasts, and enforces atomic acceptance', async () => {
    if (!app) {
      throw new Error('Integration test application was not initialized.');
    }
    const http = app.getHttpServer();
    const database = app.get(DatabaseService);

    const suffix = String(randomInt(0, 10_000_000)).padStart(7, '0');
    const customer = await registerUser(
      http,
      `cust-${suffix}@alyani.test`,
      'customer',
      'DGK Customer',
    );
    const elecProvider1 = await registerUser(
      http,
      `elec1-${suffix}@alyani.test`,
      'provider',
      'DGK Electrician One',
    );
    const elecProvider2 = await registerUser(
      http,
      `elec2-${suffix}@alyani.test`,
      'provider',
      'DGK Electrician Two',
    );
    const plumberProvider = await registerUser(
      http,
      `plumb-${suffix}@alyani.test`,
      'provider',
      'DGK Plumber',
    );

    createdUserIds.push(
      customer.user.id,
      elecProvider1.user.id,
      elecProvider2.user.id,
      plumberProvider.user.id,
    );
    createdProviderIds.push(
      elecProvider1.user.id,
      elecProvider2.user.id,
      plumberProvider.user.id,
    );

    const [elecCat, plumbCat] = await Promise.all([
      database.query<CategoryRow>(
        `SELECT id FROM public.service_categories WHERE slug = 'electrician' AND is_active = TRUE`,
      ),
      database.query<CategoryRow>(
        `SELECT id FROM public.service_categories WHERE slug = 'plumber' AND is_active = TRUE`,
      ),
    ]);
    const electricianId = elecCat.rows[0]?.id;
    const plumberId = plumbCat.rows[0]?.id;
    if (!electricianId || !plumberId) {
      throw new Error('Required active categories are missing.');
    }

    for (const pid of createdProviderIds) {
      await database.query(
        `UPDATE public.provider_profiles SET is_verified = TRUE, is_locked = FALSE, city = 'Dera Ghazi Khan' WHERE user_id = $1`,
        [pid],
      );
    }

    await request(http)
      .patch('/providers/status')
      .set('Authorization', `Bearer ${elecProvider1.access_token}`)
      .send({
        is_online: true,
        city: 'Dera Ghazi Khan',
        category_ids: [electricianId],
      })
      .expect(200);

    await request(http)
      .patch('/providers/status')
      .set('Authorization', `Bearer ${elecProvider2.access_token}`)
      .send({
        is_online: true,
        city: 'Dera Ghazi Khan',
        category_ids: [electricianId],
      })
      .expect(200);

    await request(http)
      .patch('/providers/status')
      .set('Authorization', `Bearer ${plumberProvider.access_token}`)
      .send({
        is_online: true,
        city: 'Dera Ghazi Khan',
        category_ids: [plumberId],
      })
      .expect(200);

    // City fallback discovery should return only electricians in Dera Ghazi Khan (not the plumber)
    const nearbyRes = await request(http)
      .get('/providers/nearby')
      .query({ city: 'Dera Ghazi Khan', category_id: electricianId })
      .expect(200);
    const ids = (nearbyRes.body as Array<{ user_id: string }>).map(
      (p) => p.user_id,
    );
    expect(ids).toContain(elecProvider1.user.id);
    expect(ids).toContain(elecProvider2.user.id);
    expect(ids).not.toContain(plumberProvider.user.id);

    // Create electrician booking with dynamic form details and broadcast
    const bookingRes = await request(http)
      .post('/bookings')
      .set('Authorization', `Bearer ${customer.access_token}`)
      .send({
        category_id: electricianId,
        city: 'Dera Ghazi Khan',
        address_text: 'Block H, Dera Ghazi Khan',
        booking_details: {
          work_details: 'UPS wiring fault',
          urgency: 'urgent',
        },
        offered_price_pkr: 500,
      })
      .expect(201);
    const bookingId = (bookingRes.body as { id: string }).id;
    createdBookingIds.push(bookingId);

    // Concurrent acceptance: one succeeds (201), one gets Conflict (409)
    const [a1, a2] = await Promise.all([
      request(http)
        .post(`/bookings/${bookingId}/accept`)
        .set('Authorization', `Bearer ${elecProvider1.access_token}`),
      request(http)
        .post(`/bookings/${bookingId}/accept`)
        .set('Authorization', `Bearer ${elecProvider2.access_token}`),
    ]);
    const statuses = [a1.status, a2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
  });

  async function registerUser(
    http: App,
    email: string,
    role: 'customer' | 'provider',
    fullName: string,
  ): Promise<AuthResponse> {
    const res = await request(http)
      .post('/auth/register')
      .send({
        email,
        password: 'Password123!',
        full_name: fullName,
        role,
      })
      .expect(201);
    return res.body as AuthResponse;
  }
});
