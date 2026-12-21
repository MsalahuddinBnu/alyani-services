import { DatabaseService } from '../database/database.service.js';
import { WalletService } from './wallet.service.js';

describe('WalletService commission enforcement', () => {
  it('records acceptance commission, increments the picked count, and applies both limits', async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ amount_pkr: '30.00' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            {
              wallet_balance_pkr: '1030.00',
              picked_customers_count: 4,
              is_locked: true,
              is_online: false,
            },
          ],
        }),
    };
    const service = new WalletService({} as DatabaseService);

    await service.recordAcceptedBooking(client as never, {
      id: 'booking-id',
      provider_id: 'provider-id',
      category_id: 7,
      offered_amount_pkr: 2000,
    });

    expect(client.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('ELSE settings.flat_lead_fee_pkr'),
      ['provider-id', 'booking-id', 2000, 7],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining(
        'picked_customers_count = profile.picked_customers_count',
      ),
      ['provider-id', '30.00', true],
    );
    expect(client.query.mock.calls[2]?.[0]).toContain(
      'CASE WHEN $3::boolean THEN 1 ELSE 0 END',
    );
    expect(client.query.mock.calls[2]?.[0]).toContain(
      'settings.commission_block_limit_pkr',
    );
  });

  it('does not charge a second commission when an accepted booking completes', async () => {
    const client = {
      query: vi.fn().mockResolvedValueOnce({ rows: [{ id: 'ledger-id' }] }),
    };
    const service = new WalletService({} as DatabaseService);

    await service.recordCompletedBooking(client as never, {
      id: 'booking-id',
      provider_id: 'provider-id',
      category_id: 7,
      agreed_price_pkr: '5000.00',
    });

    expect(client.query).toHaveBeenCalledOnce();
  });
});
