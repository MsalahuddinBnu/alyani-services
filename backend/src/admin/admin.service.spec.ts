import { ConflictException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { AdminService } from './admin.service.js';
import { KycDecision } from './dto/review-kyc.dto.js';

describe('AdminService commission controls', () => {
  it('unlocks providers without clearing their commission balance or picked count', async () => {
    const database = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            user_id: 'provider-id',
            is_locked: false,
            is_online: false,
            wallet_balance_pkr: '125.50',
            picked_customers_count: 7,
          },
        ],
      }),
    };
    const service = new AdminService(
      database as never as DatabaseService,
      {} as NotificationsService,
      {} as WalletService,
    );

    await expect(
      service.setProviderLock('provider-id', false),
    ).resolves.toMatchObject({
      wallet_balance_pkr: 125.5,
      picked_customers_count: 7,
      is_locked: false,
      is_online: false,
    });
    expect(database.query.mock.calls[0]?.[0]).not.toContain(
      'wallet_balance_pkr =',
    );
    expect(database.query.mock.calls[0]?.[0]).not.toContain(
      'picked_customers_count =',
    );
  });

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

  describe('AdminService KYC review notifications', () => {
    it.each([
      [
        KycDecision.Approve,
        'approved',
        'KYC_APPROVED',
        'kyc-review:kyc-record-id:approved',
        'You can now go online and accept jobs.',
      ],
      [
        KycDecision.Reject,
        'rejected',
        'KYC_REJECTED',
        'kyc-review:kyc-record-id:rejected',
        'Your CNIC details were not approved. Review the admin notes and resubmit.',
      ],
    ] as const)(
      'persists a typed, deduplicated notification for a %s decision',
      async (decision, status, type, eventKey, body) => {
        const client = {
          query: vi
            .fn()
            .mockResolvedValueOnce({
              rows: [
                {
                  id: 'kyc-record-id',
                  user_id: 'provider-id',
                  record_type: 'kyc_doc',
                  status: 'pending',
                },
              ],
            })
            .mockResolvedValueOnce({ rowCount: 1 })
            .mockResolvedValueOnce({
              rows: [
                {
                  id: 'kyc-record-id',
                  user_id: 'provider-id',
                  cnic_number: '1234567890123',
                  status,
                  admin_notes: null,
                  created_at: new Date(),
                },
              ],
            }),
        };
        const database = {
          transaction: (work: (client: never) => Promise<unknown>) =>
            work(client as never),
        };
        const notifyUser = vi.fn().mockResolvedValue(undefined);
        const service = new AdminService(
          database as never as DatabaseService,
          { notifyUser } as never as NotificationsService,
          {} as WalletService,
        );

        await service.reviewKyc('kyc-record-id', { decision });

        expect(notifyUser).toHaveBeenCalledWith(
          client,
          'provider-id',
          expect.objectContaining({
            type,
            event_key: eventKey,
            body_en: body,
          }),
        );
      },
    );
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

  it('deletes bookings transactionally with audit snapshot and blocks when wallet_ledger exists', async () => {
    const blockedClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ id: 'booking-1', booking_snapshot: { status: 'accepted' } }],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 'ledger-1' }],
        }),
    };
    const blockedService = new AdminService(
      {
        transaction: (work: (client: never) => Promise<unknown>) =>
          work(blockedClient as never),
      } as never as DatabaseService,
      {} as NotificationsService,
      {} as WalletService,
    );

    await expect(
      blockedService.deleteBookings(['booking-1'], 'admin-1'),
    ).rejects.toThrow(ConflictException);

    const deleteClient = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-2',
              booking_snapshot: { id: 'booking-2', status: 'cancelled' },
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValue({ rows: [] }),
    };
    const deleteService = new AdminService(
      {
        transaction: (work: (client: never) => Promise<unknown>) =>
          work(deleteClient as never),
      } as never as DatabaseService,
      {} as NotificationsService,
      {} as WalletService,
    );

    await expect(
      deleteService.deleteBookings(['booking-2'], 'admin-1'),
    ).resolves.toEqual({ success: true, deleted_count: 1 });
    expect(deleteClient.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO public.admin_booking_deletion_audit'),
      ['booking-2', 'admin-1', '{"id":"booking-2","status":"cancelled"}'],
    );
    expect(deleteClient.query).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM public.bookings WHERE id = $1'),
      ['booking-2'],
    );
  });

  it('moderates reviews with audit trail and recalculates provider rating without altering star rating', async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'review-1',
              provider_id: 'provider-1',
              rating: 2,
              moderation_status: 'reported',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            {
              total_reviews: 2,
              average_rating: '4.50',
              star_1: 0,
              star_2: 0,
              star_3: 0,
              star_4: 1,
              star_5: 1,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };

    const service = new AdminService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(client as never),
      } as never as DatabaseService,
      {} as NotificationsService,
      {} as WalletService,
    );

    const moderated = await service.moderateReview('review-1', 'admin-1', {
      status: 'hidden',
      reason: 'Abusive language',
    });

    expect(moderated).toEqual({
      review_id: 'review-1',
      rating: 2,
      moderation_status: 'hidden',
      moderation_reason: 'Abusive language',
      provider_rating: {
        average_rating: 4.5,
        total_reviews: 2,
        rating_distribution: { '1': 0, '2': 0, '3': 0, '4': 1, '5': 1 },
      },
    });
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO public.provider_review_moderation_audit'),
      ['review-1', 'admin-1', 'reported', 'hidden', 'Abusive language'],
    );
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('SET average_rating = $2::numeric'),
      [
        'provider-1',
        '4.50',
        2,
        JSON.stringify({ '1': 0, '2': 0, '3': 0, '4': 1, '5': 1 }),
      ],
    );
  });
});
