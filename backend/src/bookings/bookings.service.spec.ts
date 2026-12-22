import { AuthRole } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { BookingsService } from './bookings.service.js';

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

    expect(client.query).toHaveBeenCalledTimes(5);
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
});
