import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomInt } from 'node:crypto';
import type { QueryResultRow } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { DatabaseService } from '../src/database/database.service.js';

interface AuthResponse {
  access_token: string;
  user: {
    id: string;
    phone: string;
    full_name: string;
    role: 'customer' | 'provider' | 'admin';
  };
}

interface IdRow extends QueryResultRow {
  id: string;
}

interface CategoryRow extends QueryResultRow {
  id: number;
}

describe('Phase 2B booking, KYC, and wallet workflow', () => {
  let app: INestApplication<App> | undefined;
  let categoryId: number | undefined;
  let providerUserId: string | undefined;
  let bookingId: string | undefined;
  let createdUserIds: string[] = [];

  beforeEach(async () => {
    categoryId = undefined;
    providerUserId = undefined;
    bookingId = undefined;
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
      if (bookingId) {
        await database.query(
          'DELETE FROM public.messages WHERE booking_id = $1',
          [bookingId],
        );
        await database.query(
          'DELETE FROM public.booking_bids WHERE booking_id = $1',
          [bookingId],
        );
        await database.query(
          'DELETE FROM public.wallet_ledger WHERE booking_id = $1',
          [bookingId],
        );
      }
      if (providerUserId) {
        await database.query(
          'DELETE FROM public.wallet_ledger WHERE provider_id = $1',
          [providerUserId],
        );
        await database.query(
          `DELETE FROM public.kyc_and_disputes
           WHERE user_id = $1 AND record_type = 'kyc_doc'`,
          [providerUserId],
        );
        await database.query(
          'DELETE FROM public.provider_services WHERE provider_id = $1',
          [providerUserId],
        );
      }
      if (bookingId) {
        await database.query('DELETE FROM public.bookings WHERE id = $1', [
          bookingId,
        ]);
      }
      if (providerUserId) {
        await database.query(
          'DELETE FROM public.provider_profiles WHERE user_id = $1',
          [providerUserId],
        );
      }
      if (createdUserIds.length > 0) {
        await database.query(
          'DELETE FROM public.users WHERE id = ANY($1::uuid[])',
          [createdUserIds],
        );
      }
      if (categoryId !== undefined) {
        await database.query(
          'DELETE FROM public.service_categories WHERE id = $1',
          [categoryId],
        );
      }
    } finally {
      await app.close();
    }
  });

  it('runs admin KYC and commission controls through provider quote, lock, and settlement', async () => {
    if (!app) {
      throw new Error('Integration test application was not initialized.');
    }

    const http = app.getHttpServer();
    const database = app.get(DatabaseService);
    const suffix = `${Date.now().toString(36)}-${randomInt(100000, 999999)}`;
    const phoneSuffix = String(randomInt(0, 10_000_000)).padStart(7, '0');
    const categorySlug = `phase2b-test-${suffix}`;
    const cnicNumber = `${randomInt(10000, 99999)}${String(
      randomInt(0, 10_000_000),
    ).padStart(7, '0')}${randomInt(0, 10)}`;

    const categoryResult = await database.query<CategoryRow>(
      `INSERT INTO public.service_categories (
         slug, name_en, name_ur, pricing_mode, base_visit_fee_pkr,
         commission_rate_pct, is_active
       )
       VALUES ($1, 'Integration Electrician', 'ٹیسٹ', 'fixed_visit', 500, 15, TRUE)
       RETURNING id`,
      [categorySlug],
    );
    categoryId = categoryResult.rows[0]?.id;
    if (categoryId === undefined) {
      throw new Error('Could not create the temporary integration category.');
    }

    const adminPhone = `+92301${phoneSuffix}`;
    const adminSeed = await database.query<IdRow>(
      `INSERT INTO public.users (phone, full_name, role)
       VALUES ($1, 'Phase 2B Integration Admin', 'admin')
       RETURNING id`,
      [adminPhone],
    );
    const adminUserId = adminSeed.rows[0]?.id;
    if (!adminUserId) {
      throw new Error('Could not provision the temporary integration admin.');
    }
    createdUserIds.push(adminUserId);

    const admin = await signIn(http, adminPhone, 'admin', 'Integration Admin');
    const customer = await signIn(
      http,
      `+92300${phoneSuffix}`,
      'customer',
      'Lahore Integration Customer',
    );
    const provider = await signIn(
      http,
      `+92333${phoneSuffix}`,
      'provider',
      'DHA Phase 7 Electrician',
    );
    providerUserId = provider.user.id;

    await request(http).get('/notifications').expect(401);

    const bulkCategory = await request(http)
      .get('/admin/categories')
      .set('Authorization', `Bearer ${admin.access_token}`)
      .expect(200);
    expect(
      bulkCategory.body.find(
        (category: { slug: string }) =>
          category.slug === 'bulk-material-delivery',
      ),
    ).toMatchObject({
      pricing_mode: 'bidding',
      base_visit_fee_pkr: 0,
      commission_rate_pct: 3,
      is_active: true,
    });

    await request(http)
      .patch(`/admin/categories/${categoryId}/commission`)
      .set('Authorization', `Bearer ${customer.access_token}`)
      .send({ commission_rate_pct: 10 })
      .expect(403);

    const commissionResponse = await request(http)
      .patch(`/admin/categories/${categoryId}/commission`)
      .set('Authorization', `Bearer ${admin.access_token}`)
      .send({ commission_rate_pct: 10, base_visit_fee_pkr: 500 })
      .expect(200);
    expect(commissionResponse.body).toMatchObject({
      commission_rate_pct: 10,
      base_visit_fee_pkr: 500,
    });

    const activeCategories = await request(http)
      .get('/categories')
      .expect(200);
    expect(
      activeCategories.body.some(
        (category: { id: number }) => category.id === categoryId,
      ),
    ).toBe(true);

    const cnicPath = `integration-test/${suffix}/cnic-front.jpg`;
    const kycResponse = await request(http)
      .post('/kyc/submit')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .send({
        cnic_number: cnicNumber,
        document_paths: [cnicPath],
      })
      .expect(201);
    const kycRecordId = kycResponse.body.records[0].id as string;
    expect(kycResponse.body.is_verified).toBe(false);

    const adminNotificationsAfterSubmit = await request(http)
      .get('/notifications')
      .set('Authorization', `Bearer ${admin.access_token}`)
      .expect(200);
    const approvalRequest = adminNotificationsAfterSubmit.body.find(
      (notification: { title_en: string }) =>
        notification.title_en === 'New Approval Request',
    );
    expect(approvalRequest).toMatchObject({
      title_ur: 'نئی اپروول درخواست',
      is_read: false,
    });
    const markedApprovalRequestRead = await request(http)
      .patch(`/notifications/${approvalRequest.id}/read`)
      .set('Authorization', `Bearer ${admin.access_token}`)
      .expect(200);
    expect(markedApprovalRequestRead.body.is_read).toBe(true);
    await request(http)
      .patch(`/notifications/${approvalRequest.id}/read`)
      .set('Authorization', `Bearer ${customer.access_token}`)
      .expect(404);

    const pendingKyc = await request(http)
      .get('/admin/kyc/pending')
      .set('Authorization', `Bearer ${admin.access_token}`)
      .expect(200);
    expect(
      pendingKyc.body.some(
        (record: { id: string }) => record.id === kycRecordId,
      ),
    ).toBe(true);

    const reviewResponse = await request(http)
      .patch(`/admin/kyc/${kycRecordId}/review`)
      .set('Authorization', `Bearer ${admin.access_token}`)
      .send({ decision: 'approve', admin_notes: 'Integration test approval' })
      .expect(200);
    expect(reviewResponse.body.is_verified).toBe(true);

    const providerNotificationsAfterReview = await request(http)
      .get('/notifications')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .expect(200);
    expect(
      providerNotificationsAfterReview.body.some(
        (notification: { title_en: string; title_ur: string }) =>
          notification.title_en === 'Account Approved!' &&
          notification.title_ur === 'اکاؤنٹ منظور ہو گیا',
      ),
    ).toBe(true);

    const creditLimitResponse = await request(http)
      .patch(`/admin/providers/${provider.user.id}/credit-limit`)
      .set('Authorization', `Bearer ${admin.access_token}`)
      .send({ credit_limit_pkr: 1000, is_locked: false })
      .expect(200);
    expect(creditLimitResponse.body.credit_limit_pkr).toBe(1000);

    const bookingLatitude = 31.465;
    const bookingLongitude = 74.417;
    await request(http)
      .patch('/providers/status')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .send({
        is_online: true,
        lat: bookingLatitude,
        lng: bookingLongitude,
        category_ids: [categoryId],
      })
      .expect(200);

    const bookingResponse = await request(http)
      .post('/bookings')
      .set('Authorization', `Bearer ${customer.access_token}`)
      .send({
        category_id: categoryId,
        lat: bookingLatitude,
        lng: bookingLongitude,
        address_text: 'DHA Phase 7, Lahore',
        description: 'Install a ceiling fan',
        offered_price_pkr: 500,
      })
      .expect(201);
    bookingId = bookingResponse.body.id as string;
    expect(bookingResponse.body).toMatchObject({
      pricing_mode: 'fixed_visit',
      status: 'searching',
      offered_price_pkr: 500,
      agreed_price_pkr: null,
      base_visit_fee_pkr: 500,
    });

    const adminBookings = await request(http)
      .get('/admin/bookings')
      .set('Authorization', `Bearer ${admin.access_token}`)
      .expect(200);
    expect(
      adminBookings.body.find(
        (booking: { id: string }) => booking.id === bookingId,
      ),
    ).toMatchObject({
      category_name: 'Integration Electrician',
      status: 'searching',
      offered_price_pkr: 500,
      agreed_price_pkr: null,
    });

    const customerBookings = await request(http)
      .get('/bookings/mine')
      .set('Authorization', `Bearer ${customer.access_token}`)
      .expect(200);
    expect(
      customerBookings.body.some(
        (booking: { id: string }) => booking.id === bookingId,
      ),
    ).toBe(true);

    const available = await request(http)
      .get('/bookings/available')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .expect(200);
    expect(
      available.body.some((booking: { id: string }) => booking.id === bookingId),
    ).toBe(true);

    await request(http)
      .post(`/bookings/${bookingId}/accept`)
      .set('Authorization', `Bearer ${provider.access_token}`)
      .expect(201);
    const customerNotificationsAfterAccept = await request(http)
      .get('/notifications')
      .set('Authorization', `Bearer ${customer.access_token}`)
      .expect(200);
    expect(
      customerNotificationsAfterAccept.body.some(
        (notification: { title_en: string }) =>
          notification.title_en === 'Provider accepted your booking',
      ),
    ).toBe(true);
    await request(http)
      .post(`/bookings/${bookingId}/messages`)
      .set('Authorization', `Bearer ${customer.access_token}`)
      .send({ content: 'Please inspect the wiring too.' })
      .expect(201);
    const messages = await request(http)
      .get(`/bookings/${bookingId}/messages`)
      .set('Authorization', `Bearer ${provider.access_token}`)
      .expect(200);
    expect(messages.body).toHaveLength(1);

    const quote = await request(http)
      .post(`/bookings/${bookingId}/quote`)
      .set('Authorization', `Bearer ${provider.access_token}`)
      .send({
        quoted_price_pkr: 10000,
        work_notes: 'Provider quote includes parts and labor.',
      })
      .expect(201);
    expect(quote.body.quoted_price_pkr).toBe(10000);
    const customerNotificationsAfterQuote = await request(http)
      .get('/notifications')
      .set('Authorization', `Bearer ${customer.access_token}`)
      .expect(200);
    expect(
      customerNotificationsAfterQuote.body.some(
        (notification: { title_en: string }) =>
          notification.title_en === 'New provider quote',
      ),
    ).toBe(true);

    const approvedQuote = await request(http)
      .patch(`/bookings/${bookingId}/quote/approve`)
      .set('Authorization', `Bearer ${customer.access_token}`)
      .expect(200);
    expect(approvedQuote.body).toMatchObject({
      agreed_price_pkr: 10000,
      status: 'in_progress',
    });

    const assignedBookings = await request(http)
      .get('/bookings/mine')
      .set('Authorization', `Bearer ${customer.access_token}`)
      .expect(200);
    expect(
      assignedBookings.body.find(
        (booking: { id: string }) => booking.id === bookingId,
      ),
    ).toMatchObject({
      provider_phone: provider.user.phone,
      provider_is_verified: true,
      quoted_price_pkr: 10000,
      quote_approved: true,
    });

    await request(http)
      .patch(`/bookings/${bookingId}/status`)
      .set('Authorization', `Bearer ${provider.access_token}`)
      .send({ status: 'completed' })
      .expect(200);

    const walletAfterCompletion = await request(http)
      .get('/wallet/me')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .expect(200);
    expect(walletAfterCompletion.body).toMatchObject({
      wallet_balance_pkr: 1000,
      credit_limit_pkr: 1000,
      is_locked: true,
      is_online: false,
    });
    expect(
      walletAfterCompletion.body.ledger.some(
        (entry: { entry_type: string; amount_pkr: number }) =>
          entry.entry_type === 'commission_due' && entry.amount_pkr === 1000,
      ),
    ).toBe(true);

    const settlement = await request(http)
      .post('/wallet/settle')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .send({
        amount_pkr: 250,
        payment_method: 'jazzcash',
        payment_reference: `phase2b-${suffix}`,
      })
      .expect(201);
    expect(settlement.body).toMatchObject({
      wallet_balance_pkr: 750,
      credit_limit_pkr: 1000,
      is_locked: false,
      is_online: false,
    });

    await request(http)
      .post('/wallet/settle')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .send({
        amount_pkr: 250,
        payment_method: 'jazzcash',
        payment_reference: `phase2b-${suffix}`,
      })
      .expect(409);

    const finalKycStatus = await request(http)
      .get('/kyc/status')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .expect(200);
    expect(finalKycStatus.body.is_verified).toBe(true);

    const resubmittedKyc = await request(http)
      .post('/kyc/submit')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .send({
        cnic_number: cnicNumber,
        document_paths: [`integration-test/${suffix}/cnic-resubmission.jpg`],
      })
      .expect(201);
    await request(http)
      .patch(`/admin/kyc/${resubmittedKyc.body.records[0].id}/review`)
      .set('Authorization', `Bearer ${admin.access_token}`)
      .send({ decision: 'reject', admin_notes: 'Integration test rejection' })
      .expect(200);
    const providerNotificationsAfterRejection = await request(http)
      .get('/notifications')
      .set('Authorization', `Bearer ${provider.access_token}`)
      .expect(200);
    expect(
      providerNotificationsAfterRejection.body.some(
        (notification: { title_en: string; body_en: string }) =>
          notification.title_en === 'KYC Review Update' &&
          notification.body_en.includes('not approved'),
      ),
    ).toBe(true);

    expect(customer.user.role).toBe('customer');
    expect(provider.user.full_name).toBe('DHA Phase 7 Electrician');
  }, 60_000);

  async function signIn(
    http: App,
    phone: string,
    role: 'customer' | 'provider' | 'admin',
    fullName: string,
  ): Promise<AuthResponse> {
    await request(http)
      .post('/auth/request-otp')
      .send({ phone, role })
      .expect(201);
    const response = await request(http)
      .post('/auth/verify-otp')
      .send({ phone, otp: '123456', role, full_name: fullName })
      .expect(201);
    const auth = response.body as AuthResponse;
    if (!createdUserIds.includes(auth.user.id)) {
      createdUserIds.push(auth.user.id);
    }
    return auth;
  }
});
