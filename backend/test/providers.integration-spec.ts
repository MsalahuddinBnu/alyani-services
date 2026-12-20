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
    phone: string;
    full_name: string;
    role: 'customer' | 'provider';
  };
}

interface CategoryRow extends QueryResultRow {
  id: number;
}

interface NearbyProvider {
  user_id: string;
  full_name: string;
  distance_km: number;
  rating_avg: number;
}

describe('Auth and provider discovery integration', () => {
  let app: INestApplication<App> | undefined;
  let providerUserId: string | undefined;
  let createdUserIds: string[] = [];

  beforeEach(async () => {
    providerUserId = undefined;
    createdUserIds = [];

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
    if (!app) {
      return;
    }

    try {
      const database = app.get(DatabaseService);
      if (providerUserId) {
        await database.query(
          'DELETE FROM public.provider_services WHERE provider_id = $1',
          [providerUserId],
        );
        await database.query(
          'DELETE FROM public.provider_profiles WHERE user_id = $1',
          [providerUserId],
        );
      }
      for (const userId of createdUserIds) {
        await database.query('DELETE FROM public.users WHERE id = $1', [userId]);
      }
    } finally {
      await app.close();
    }
  });

  it('authenticates Lahore users and finds an online DHA Phase 7 electrician', async () => {
    if (!app) {
      throw new Error('Integration test application was not initialized.');
    }

    const http = app.getHttpServer();
    const suffix = String(randomInt(0, 10_000_000)).padStart(7, '0');
    const customer = await login(
      http,
      `+92300${suffix}`,
      'customer',
      'Lahore Integration Customer',
    );
    const provider = await login(
      http,
      `+92333${suffix}`,
      'provider',
      'DHA Phase 7 Electrician',
    );
    providerUserId = provider.user.id;

    const database = app.get(DatabaseService);
    const categoryResult = await database.query<CategoryRow>(
      `SELECT id FROM public.service_categories
       WHERE slug = $1 AND is_active = TRUE`,
      ['electrician'],
    );
    const electricianCategory = categoryResult.rows[0];
    if (!electricianCategory) {
      throw new Error('Active electrician service category is missing.');
    }

    await database.query(
      `UPDATE public.provider_profiles
       SET is_verified = TRUE, is_locked = TRUE
       WHERE user_id = $1`,
      [provider.user.id],
    );

    const providerLatitude = 31.465;
    const providerLongitude = 74.417;
    const statusUpdate = {
      is_online: true,
      lat: providerLatitude,
      lng: providerLongitude,
      category_ids: [electricianCategory.id],
    };
    await request(http)
      .patch('/providers/status')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .send(statusUpdate)
      .expect(403);

    await database.query(
      'UPDATE public.provider_profiles SET is_locked = FALSE WHERE user_id = $1',
      [provider.user.id],
    );

    await request(http)
      .patch('/providers/status')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .send(statusUpdate)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          is_online: true,
          current_location: {
            lat: expect.closeTo(providerLatitude, 5),
            lng: expect.closeTo(providerLongitude, 5),
          },
          category_ids: [electricianCategory.id],
        });
      });

    const nearbyResponse = await request(http)
      .get('/providers/nearby')
      .query({
        lat: providerLatitude + 0.001,
        lng: providerLongitude + 0.001,
        category_id: electricianCategory.id,
        radius_km: 10,
      })
      .expect(200);
    const nearbyProviders = nearbyResponse.body as NearbyProvider[];

    expect(customer.user.role).toBe('customer');
    expect(provider.user.role).toBe('provider');
    expect(nearbyProviders.some((item) => item.user_id === provider.user.id)).toBe(
      true,
    );
  });

  async function login(
    http: App,
    phone: string,
    role: 'customer' | 'provider',
    fullName: string,
  ): Promise<AuthResponse> {
    await request(http)
      .post('/auth/request-otp')
      .send({ phone, role })
      .expect(201)
      .expect({
        success: true,
        message: 'OTP sent (use 123456 in dev)',
      });

    const response = await request(http)
      .post('/auth/verify-otp')
      .send({ phone, otp: '123456', role, full_name: fullName })
      .expect(201);
    const auth = response.body as AuthResponse;
    createdUserIds.push(auth.user.id);
    return auth;
  }
});
