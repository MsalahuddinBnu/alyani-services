import { ConflictException, ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { AuthRole } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { BookingsService } from './bookings.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';

describe('BookingsService acceptance commission', () => {
  const provider = { id: 'provider-id', phone: null, role: AuthRole.Provider };

  it('records commission and a picked customer when a provider accepts a visit', async () => {
    const booking = {
      id: 'booking-id',
      customer_id: 'customer-id',
      provider_id: null,
      category_id: 7,
      pricing_mode: 'fixed_visit',
      status: 'searching',
      offered_price_pkr: '2000.00',
      agreed_price_pkr: null,
      quoted_price_pkr: null,
      quote_approved: false,
    };
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [booking] })
        .mockResolvedValueOnce({ rows: [{ user_id: provider.id }] })
        .mockResolvedValueOnce({
          rows: [{ id: booking.id, provider_id: provider.id, status: 'accepted' }],
        }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const notifications = { notifyUser: vi.fn().mockResolvedValue(undefined) };
    const wallet = { recordAcceptedBooking: vi.fn().mockResolvedValue(undefined) };
    const service = new BookingsService(
      database as never as DatabaseService,
      notifications as never as NotificationsService,
      wallet as never as WalletService,
    );

    await service.acceptFixedVisit(provider, booking.id);

    expect(wallet.recordAcceptedBooking).toHaveBeenCalledWith(client, {
      id: booking.id,
      provider_id: provider.id,
      category_id: booking.category_id,
      offered_amount_pkr: 2000,
    });
  });

  it('uses the accepted provider bid as the commission basis', async () => {
    const booking = {
      id: 'booking-id',
      customer_id: 'customer-id',
      provider_id: null,
      category_id: 7,
      pricing_mode: 'bidding',
      status: 'bidding',
      offered_price_pkr: '0.00',
      agreed_price_pkr: null,
      quoted_price_pkr: null,
      quote_approved: false,
    };
    const bid = {
      id: 'bid-id',
      provider_id: provider.id,
      offered_price_pkr: '1500.00',
    };
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [booking] })
        .mockResolvedValueOnce({ rows: [bid] })
        .mockResolvedValueOnce({ rows: [{ user_id: provider.id }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const service = new BookingsService(
      database as never as DatabaseService,
      { notifyUser: vi.fn() } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn().mockResolvedValue(undefined) } as never as WalletService,
    );

    await service.acceptBid(
      { id: booking.customer_id, phone: null, role: AuthRole.Customer },
      booking.id,
      bid.id,
    );

    expect(client.query).toHaveBeenCalledTimes(6);
  });

  it('creates a booking with city fallback when GPS coordinates are unavailable', async () => {
    const customer = { id: 'customer-id', phone: null, role: AuthRole.Customer };
    const database = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 7,
              pricing_mode: 'fixed_visit',
              base_visit_fee_pkr: '500.00',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-city-id',
              pricing_mode: 'fixed_visit',
              status: 'searching',
              offered_price_pkr: '500.00',
              agreed_price_pkr: null,
              created_at: new Date(),
            },
          ],
        }),
    };
    const service = new BookingsService(
      database as never as DatabaseService,
      { notifyUser: vi.fn() } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );

    const created = await service.create(customer, {
      category_id: 7,
      address_text: 'Johar Town Block H',
      city: 'Lahore',
      description: 'AC not cooling',
      offered_price_pkr: 500,
    });

    expect(created.id).toBe('booking-city-id');
    expect(database.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO public.bookings'),
      [
        customer.id,
        7,
        'fixed_visit',
        'searching',
        null,
        null,
        'Johar Town Block H, Lahore',
        'AC not cooling',
        500,
        'Lahore',
        null,
        'broadcast',
        '{}',
        [],
      ],
    );
  });

  it('returns city-matched available jobs with null distance when GPS is missing', async () => {
    const database = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ user_id: provider.id }] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'job-1',
              category_id: 7,
              category_slug: 'ac-repair',
              category_name: 'AC Repair',
              pricing_mode: 'fixed_visit',
              status: 'searching',
              address_text: 'Model Town, Lahore',
              description: 'Gas refill needed',
              offered_price_pkr: '1000.00',
              lat: null,
              lng: null,
              distance_km: null,
              created_at: new Date(),
            },
          ],
        }),
    };
    const service = new BookingsService(
      database as never as DatabaseService,
      { notifyUser: vi.fn() } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );

    const jobs = await service.findAvailable(provider);
    expect(jobs).toEqual([
      expect.objectContaining({
        id: 'job-1',
        address_text: 'Model Town, Lahore',
        offered_price_pkr: 1000,
        lat: null,
        lng: null,
        distance_km: null,
      }),
    ]);
  });

  it('masks exact street/house address and GPS coordinates in findAvailable before acceptance', async () => {
    const database = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ user_id: provider.id }] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'job-secret',
              category_id: 7,
              category_slug: 'ac-repair',
              category_name: 'AC Repair',
              pricing_mode: 'fixed_visit',
              status: 'searching',
              address_text: 'House 45-B, Street 9, Johar Town, Lahore',
              description: 'AC service',
              offered_price_pkr: '500.00',
              lat: 31.4697,
              lng: 74.2728,
              distance_km: 2.3,
              created_at: new Date(),
            },
          ],
        }),
    };
    const service = new BookingsService(
      database as never as DatabaseService,
      { notifyUser: vi.fn() } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );

    const jobs = await service.findAvailable(provider);
    expect(jobs[0]).toMatchObject({
      address_text: 'Johar Town, Lahore',
      lat: null,
      lng: null,
      distance_km: 2.3,
    });
  });

  it('retains commission and auto-suspends provider after cancelling more than 2 accepted jobs', async () => {
    const acceptedBooking = {
      id: 'booking-cancel-3',
      customer_id: 'customer-id',
      provider_id: provider.id,
      category_id: 7,
      pricing_mode: 'fixed_visit',
      status: 'accepted',
      offered_price_pkr: '500.00',
      agreed_price_pkr: null,
      quoted_price_pkr: null,
      quote_approved: false,
    };
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [acceptedBooking] })
        .mockResolvedValueOnce({
          rows: [{ id: acceptedBooking.id, status: 'cancelled', completed_at: null }],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ count: 3 }] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const notifications = {
      notifyUser: vi.fn().mockResolvedValue(undefined),
      notifyAdmins: vi.fn().mockResolvedValue(undefined),
    };
    const service = new BookingsService(
      database as never as DatabaseService,
      notifications as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );

    await service.updateStatus(provider, acceptedBooking.id, 'cancelled' as never);

    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('SET is_locked = TRUE'),
      [provider.id],
    );
    expect(notifications.notifyUser).toHaveBeenCalledOnce();
    expect(notifications.notifyAdmins).toHaveBeenCalledOnce();
  });

  it('sends an idempotent direct provider request without broadcasting to unrelated pros', async () => {
    const customer = { id: 'customer-id', phone: null, role: AuthRole.Customer };
    const targetProviderId = '11111111-1111-4111-8111-111111111111';
    const bookingRow = {
      id: 'booking-direct-1',
      customer_id: customer.id,
      provider_id: null,
      target_provider_id: null,
      delivery_mode: 'direct',
      broadcasted_at: null,
      city: 'Dera Ghazi Khan',
      address_text: 'Block C, Dera Ghazi Khan',
      category_id: 1,
      pricing_mode: 'fixed_visit',
      status: 'searching',
      offered_price_pkr: '500.00',
      agreed_price_pkr: null,
      quoted_price_pkr: null,
      quote_approved: false,
    };

    const firstClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [bookingRow] })
        .mockResolvedValueOnce({
          rows: [
            {
              lat: null,
              lng: null,
              category_name_en: 'Electrician',
              category_name_ur: 'الیکٹریشن',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ user_id: targetProviderId }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const notifications = {
      notifyUser: vi.fn().mockResolvedValue(undefined),
      notifyAdmins: vi.fn(),
    };
    const service = new BookingsService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(firstClient as never),
      } as never as DatabaseService,
      notifications as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );

    const res1 = await service.requestProvider(
      customer,
      bookingRow.id,
      targetProviderId,
    );
    expect(res1).toEqual({
      booking_id: bookingRow.id,
      provider_id: targetProviderId,
      status: 'pending',
      already_requested: false,
    });
    expect(notifications.notifyUser).toHaveBeenCalledTimes(1);

    // Repeated call with existing pending direct request is idempotent
    const secondClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ ...bookingRow, target_provider_id: targetProviderId }],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              lat: null,
              lng: null,
              category_name_en: 'Electrician',
              category_name_ur: 'الیکٹریشن',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ user_id: targetProviderId }] })
        .mockResolvedValueOnce({
          rows: [
            {
              provider_id: targetProviderId,
              request_type: 'direct',
              status: 'pending',
            },
          ],
        }),
    };
    const service2 = new BookingsService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(secondClient as never),
      } as never as DatabaseService,
      notifications as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );
    const res2 = await service2.requestProvider(
      customer,
      bookingRow.id,
      targetProviderId,
    );
    expect(res2.already_requested).toBe(true);
    expect(notifications.notifyUser).toHaveBeenCalledTimes(1);
  });

  it('broadcasts ONLY to eligible online providers in exact category & city/radius and is idempotent', async () => {
    const customer = { id: 'customer-id', phone: null, role: AuthRole.Customer };
    const bookingRow = {
      id: 'booking-bcast-1',
      customer_id: customer.id,
      provider_id: null,
      target_provider_id: null,
      delivery_mode: 'direct',
      broadcasted_at: null,
      city: 'Multan',
      address_text: 'Cantt, Multan',
      category_id: 2,
      pricing_mode: 'fixed_visit',
      status: 'searching',
      offered_price_pkr: '500.00',
      agreed_price_pkr: null,
      quoted_price_pkr: null,
      quote_approved: false,
    };

    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [bookingRow] })
        .mockResolvedValueOnce({
          rows: [
            {
              lat: null,
              lng: null,
              category_name_en: 'Plumber',
              category_name_ur: 'پلمبر',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [{ user_id: 'p-1' }, { user_id: 'p-2' }],
        })
        .mockResolvedValueOnce({ rows: [{ provider_id: 'p-1' }] })
        .mockResolvedValueOnce({ rows: [] }), // p-2 already notified earlier
    };
    const notifications = {
      notifyUser: vi.fn().mockResolvedValue(undefined),
    };
    const service = new BookingsService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(client as never),
      } as never as DatabaseService,
      notifications as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );

    const res = await service.broadcastBooking(customer, bookingRow.id);
    expect(res).toEqual({
      booking_id: bookingRow.id,
      delivery_mode: 'broadcast',
      notified_count: 1,
    });
    expect(notifications.notifyUser).toHaveBeenCalledTimes(1);
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      client,
      'p-1',
      expect.objectContaining({
        event_key: `broadcast:${bookingRow.id}:p-1`,
      }),
    );
  });

  it('prevents concurrent double-acceptance and notifies remaining providers when assigned', async () => {
    const openBooking = {
      id: 'booking-race',
      customer_id: 'customer-id',
      provider_id: null,
      target_provider_id: null,
      delivery_mode: 'broadcast',
      category_id: 7,
      pricing_mode: 'fixed_visit',
      status: 'searching',
      offered_price_pkr: '500.00',
      agreed_price_pkr: null,
      quoted_price_pkr: null,
      quote_approved: false,
    };

    // Case 1: Second provider hits locked booking already claimed by provider 1
    const alreadyTakenClient = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [{ ...openBooking, provider_id: 'winner-id', status: 'accepted' }],
      }),
    };
    const raceService = new BookingsService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(alreadyTakenClient as never),
      } as never as DatabaseService,
      { notifyUser: vi.fn() } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );
    await expect(
      raceService.acceptFixedVisit(provider, openBooking.id),
    ).rejects.toThrow(ConflictException);

    // Case 2: Booking targeted directly to another provider blocks acceptance
    const otherTargetClient = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            ...openBooking,
            target_provider_id: 'other-provider',
            delivery_mode: 'direct',
          },
        ],
      }),
    };
    const directGuardService = new BookingsService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(otherTargetClient as never),
      } as never as DatabaseService,
      { notifyUser: vi.fn() } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );
    await expect(
      directGuardService.acceptFixedVisit(provider, openBooking.id),
    ).rejects.toThrow(ForbiddenException);

    // Case 3: Winner accepts and closes remaining pending requests with notifications
    const winnerClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [openBooking] })
        .mockResolvedValueOnce({ rows: [{ user_id: provider.id }] })
        .mockResolvedValueOnce({
          rows: [{ id: openBooking.id, provider_id: provider.id, status: 'accepted' }],
        })
        .mockResolvedValueOnce({
          rows: [{ provider_id: provider.id }, { provider_id: 'loser-provider' }],
        }),
    };
    const notifications = { notifyUser: vi.fn().mockResolvedValue(undefined) };
    const winnerService = new BookingsService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(winnerClient as never),
      } as never as DatabaseService,
      notifications as never as NotificationsService,
      { recordAcceptedBooking: vi.fn().mockResolvedValue(undefined) } as never as WalletService,
    );
    await winnerService.acceptFixedVisit(provider, openBooking.id);
    expect(notifications.notifyUser).toHaveBeenCalledWith(
      winnerClient,
      'loser-provider',
      expect.objectContaining({
        event_key: `booking-closed:${openBooking.id}:loser-provider`,
      }),
    );
  });

  it('uses consistent explicit PostgreSQL parameter casts on booking creation and broadcast', async () => {
    const customer = { id: 'customer-id', phone: null, role: AuthRole.Customer };
    const database = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 7,
              slug: 'electrician',
              name_en: 'Electrician',
              name_ur: 'الیکٹریشن',
              pricing_mode: 'fixed_visit',
              base_visit_fee_pkr: '500.00',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-typed-id',
              pricing_mode: 'fixed_visit',
              status: 'searching',
              offered_price_pkr: '500.00',
              agreed_price_pkr: null,
              city: 'Lahore',
              delivery_mode: 'broadcast',
              target_provider_id: null,
              booking_details: { work_details: 'Switch replacement', urgency: 'normal' },
              created_at: new Date(),
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ user_id: provider.id }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const notifications = {
      notifyUser: vi.fn().mockResolvedValue(undefined),
    };
    const service = new BookingsService(
      database as never as DatabaseService,
      notifications as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );

    await service.create(customer, {
      category_id: 7,
      lat: 31.5204,
      lng: 74.3587,
      city: 'Lahore',
      address_text: 'Gulberg III',
      booking_details: { work_details: 'Switch replacement', urgency: 'normal' },
      offered_price_pkr: 500,
    });

    const insertSql = database.query.mock.calls[1]?.[0] as string;
    expect(insertSql).toContain('$1::uuid');
    expect(insertSql).toContain('ST_MakePoint($6::double precision, $5::double precision)');
    expect(insertSql).toContain('$12::text');
    expect(insertSql).toContain("CASE WHEN $12::text = 'broadcast'");
    expect(insertSql).toContain('$13::jsonb');

    const broadcastEligibleSql = database.query.mock.calls[2]?.[0] as string;
    expect(broadcastEligibleSql).toContain(
      'ST_MakePoint($3::double precision, $2::double precision)',
    );
    expect(broadcastEligibleSql).toContain(
      '($5::text IS NOT NULL AND LOWER(TRIM(pp.city)) = LOWER(TRIM($5::text)))',
    );
    expect(broadcastEligibleSql).not.toContain('$5::varchar');
  });

  it('returns job photo_urls on findAvailable and validates up to 3 JPEG photos in CreateBookingDto', async () => {
    const jpegDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const validDto = plainToInstance(CreateBookingDto, {
      category_id: 1,
      address_text: 'Johar Town, Lahore',
      offered_price_pkr: 1000,
      photo_urls: [jpegDataUrl, jpegDataUrl, jpegDataUrl],
    });
    expect(await validate(validDto)).toHaveLength(0);

    const tooManyDto = plainToInstance(CreateBookingDto, {
      category_id: 1,
      address_text: 'Johar Town, Lahore',
      offered_price_pkr: 1000,
      photo_urls: [jpegDataUrl, jpegDataUrl, jpegDataUrl, jpegDataUrl],
    });
    expect((await validate(tooManyDto)).length).toBeGreaterThan(0);

    const wrongMimeDto = plainToInstance(CreateBookingDto, {
      category_id: 1,
      address_text: 'Johar Town, Lahore',
      offered_price_pkr: 1000,
      photo_urls: ['data:image/png;base64,iVBORw0KGgo='],
    });
    expect((await validate(wrongMimeDto)).length).toBeGreaterThan(0);

    const database = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ user_id: provider.id }] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'job-photo-1',
              category_id: 1,
              category_slug: 'electrician',
              category_name: 'Electrician',
              pricing_mode: 'fixed_visit',
              status: 'searching',
              city: 'Lahore',
              delivery_mode: 'broadcast',
              is_direct_request: false,
              booking_details: null,
              photo_urls: [jpegDataUrl],
              address_text: 'Johar Town, Lahore',
              description: 'Breaker sparking',
              offered_price_pkr: '1200.00',
              lat: null,
              lng: null,
              distance_km: null,
              created_at: new Date(),
            },
          ],
        }),
    };
    const service = new BookingsService(
      database as never as DatabaseService,
      { notifyUser: vi.fn() } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );

    const jobs = await service.findAvailable(provider);
    expect(jobs[0]?.photo_urls).toEqual([jpegDataUrl]);
  });

  it('enforces 60-minute job expiry, supports retry broadcast, and lets providers decline jobs', async () => {
    const expiredOpenBooking = {
      id: 'booking-expired-1',
      customer_id: 'customer-id',
      provider_id: null,
      target_provider_id: null,
      delivery_mode: 'broadcast',
      broadcasted_at: new Date(Date.now() - 65 * 60 * 1000),
      expires_at: new Date(Date.now() - 5 * 60 * 1000),
      category_id: 1,
      pricing_mode: 'fixed_visit',
      status: 'searching',
      offered_price_pkr: '500.00',
      agreed_price_pkr: null,
      quoted_price_pkr: null,
      quote_approved: false,
    };

    const expiredAcceptClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [expiredOpenBooking] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const bookingsService = new BookingsService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(expiredAcceptClient as never),
        query: vi
          .fn()
          .mockResolvedValueOnce({ rows: [{ user_id: provider.id }] })
          .mockResolvedValueOnce({ rows: [] }),
      } as never as DatabaseService,
      { notifyUser: vi.fn().mockResolvedValue(undefined) } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );

    await expect(
      bookingsService.acceptFixedVisit(provider, expiredOpenBooking.id),
    ).rejects.toThrow(ConflictException);

    // Retry Broadcast reactivates an expired unclaimed booking for another 60 minutes
    const retryClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ ...expiredOpenBooking, status: 'expired' }],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              lat: null,
              lng: null,
              category_name_en: 'Electrician',
              category_name_ur: 'الیکٹریشن',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ user_id: provider.id }] })
        .mockResolvedValueOnce({ rows: [{ provider_id: provider.id }] }),
    };
    const retryService = new BookingsService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(retryClient as never),
      } as never as DatabaseService,
      { notifyUser: vi.fn().mockResolvedValue(undefined) } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );
    const retryResult = await retryService.broadcastBooking(
      { id: 'customer-id', phone: null, role: AuthRole.Customer },
      expiredOpenBooking.id,
    );
    expect(retryResult).toEqual({
      booking_id: expiredOpenBooking.id,
      delivery_mode: 'broadcast',
      notified_count: 1,
    });

    // Decline removes the job from this provider's feed
    const declineClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ ...expiredOpenBooking, expires_at: new Date(Date.now() + 30 * 60 * 1000) }],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const declineService = new BookingsService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(declineClient as never),
      } as never as DatabaseService,
      { notifyUser: vi.fn() } as never as NotificationsService,
      { recordAcceptedBooking: vi.fn() } as never as WalletService,
    );
    await expect(
      declineService.declineJob(provider, expiredOpenBooking.id),
    ).resolves.toEqual({ booking_id: expiredOpenBooking.id, status: 'declined' });
  });
});
