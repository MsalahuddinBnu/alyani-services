import { BadRequestException } from '@nestjs/common';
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

  it('settles the exact full balance and unlocks without bringing the provider online', async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              wallet_balance_pkr: '125.50',
              picked_customers_count: 7,
              commission_block_limit_pkr: null,
              commission_block_limit_picked_count: null,
              is_locked: true,
              is_online: false,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            {
              wallet_balance_pkr: '0.00',
              picked_customers_count: 0,
              commission_block_limit_pkr: null,
              commission_block_limit_picked_count: null,
              is_locked: false,
              is_online: false,
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'ledger-id',
              booking_id: null,
              entry_type: 'topup_settlement',
              amount_pkr: '-125.50',
              payment_reference: 'receipt-123',
              payment_method: 'jazzcash',
              created_at: new Date(),
            },
          ],
        }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const service = new WalletService(database as never as DatabaseService);

    await expect(
      service.settleAndUnlockProvider('provider-id', {
        amount_pkr: 125.5,
        payment_method: 'jazzcash',
        payment_reference: 'receipt-123',
      }),
    ).resolves.toMatchObject({
      wallet_balance_pkr: 0,
      picked_customers_count: 0,
      is_locked: false,
      is_online: false,
    });
    expect(client.query.mock.calls[2]?.[0]).toContain(
      'wallet_balance_pkr = $2::numeric',
    );
    expect(client.query.mock.calls[2]?.[1]).toEqual([
      'provider-id',
      125.5,
      true,
    ]);
  });

  it('rejects Settle & Unlock when the payment is less than the full balance', async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              wallet_balance_pkr: '125.50',
              picked_customers_count: 7,
              commission_block_limit_pkr: null,
              commission_block_limit_picked_count: null,
              is_locked: true,
              is_online: false,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const service = new WalletService(database as never as DatabaseService);

    await expect(
      service.settleAndUnlockProvider('provider-id', {
        amount_pkr: 100,
        payment_method: 'jazzcash',
        payment_reference: 'receipt-124',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(client.query).toHaveBeenCalledTimes(3);
  });
});
