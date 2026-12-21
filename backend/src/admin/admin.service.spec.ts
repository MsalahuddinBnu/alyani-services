import { ConflictException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { AdminService } from './admin.service.js';

describe('AdminService commission controls', () => {
  it('does not unblock a provider with outstanding commission', async () => {
    const client = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            wallet_balance_pkr: '12.00',
            picked_customers_count: 3,
            commission_block_limit_pkr: null,
            commission_block_limit_picked_count: null,
            global_commission_block_limit_pkr: '1000.00',
            global_commission_block_limit_picked_count: null,
            is_locked: true,
          },
        ],
      }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const service = new AdminService(
      database as never as DatabaseService,
      {} as NotificationsService,
      {} as WalletService,
    );

    await expect(
      service.updateProviderCommissionLimits('provider-id', {
        is_locked: false,
      }),
    ).rejects.toThrow(ConflictException);
    expect(client.query).toHaveBeenCalledOnce();
  });

  it('resets the picked count only on a paid, explicit unblock', async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              wallet_balance_pkr: '0.00',
              picked_customers_count: 12,
              commission_block_limit_pkr: null,
              commission_block_limit_picked_count: null,
              global_commission_block_limit_pkr: '1000.00',
              global_commission_block_limit_picked_count: 10,
              is_locked: true,
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              user_id: 'provider-id',
              wallet_balance_pkr: '0.00',
              picked_customers_count: 0,
              commission_block_limit_pkr: null,
              commission_block_limit_picked_count: null,
              is_locked: false,
              is_online: false,
            },
          ],
        }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const service = new AdminService(
      database as never as DatabaseService,
      {} as NotificationsService,
      {} as WalletService,
    );

    await service.updateProviderCommissionLimits('provider-id', {
      is_locked: false,
    });

    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('picked_customers_count = $4'),
      ['provider-id', null, null, 0, false, true],
    );
  });
});
