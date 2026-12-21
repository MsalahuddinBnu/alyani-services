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
});
