import { AuthRole } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SocialService } from './social.service.js';
import type { PoolClient } from 'pg';

describe('SocialService anti-bypass phone masking', () => {
  const customer = { id: 'customer-id', phone: null, role: AuthRole.Customer };

  it('masks Pakistani phone numbers in chat before booking is accepted', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'booking-1',
            customer_id: customer.id,
            provider_id: null,
            category_id: 7,
            status: 'searching',
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'msg-1',
            booking_id: 'booking-1',
            sender_id: customer.id,
            content:
              'Call me on [Phone hidden until booking accepted] or [Phone hidden until booking accepted]',
            created_at: new Date(),
          },
        ],
      });
    const database = {
      query,
    };
    const service = new SocialService(
      database as never as DatabaseService,
      { notifyAdmins: vi.fn() } as never as NotificationsService,
    );

    await service.sendMessage(customer, 'booking-1', {
      content: 'Call me on 0300-1234567 or +92 321 7654321',
    });

    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO public.messages'),
      [
        'booking-1',
        customer.id,
        'Call me on [Phone hidden until booking accepted] or [Phone hidden until booking accepted]',
      ],
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('VALUES ($1, $2, $3, NOW())'),
      expect.any(Array),
    );
  });

  it('marks fetched incoming messages delivered without marking them seen', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-1',
              customer_id: customer.id,
              provider_id: 'provider-id',
              category_id: 7,
              status: 'accepted',
            },
          ],
        })
      .mockResolvedValueOnce({ rowCount: 1 })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'message-1',
            booking_id: 'booking-1',
            sender_id: 'provider-id',
            content: 'Hello',
            created_at: new Date(),
            delivered_at: new Date(),
            seen_at: null,
          },
        ],
      });
    const client = { query } as unknown as PoolClient;
    const database = {
      transaction: vi.fn(
        async (work: (transactionClient: PoolClient) => Promise<unknown>) =>
          work(client),
      ),
    } as unknown as DatabaseService;
    const service = new SocialService(
      database,
      { notifyUser: vi.fn() } as never as NotificationsService,
    );

    await expect(service.getMessages(customer, 'booking-1')).resolves.toEqual([
      expect.objectContaining({ delivered_at: expect.any(Date), seen_at: null }),
    ]);
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining(
        'SET delivered_at = COALESCE(delivered_at, NOW())',
      ),
      ['booking-1', customer.id],
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.not.stringContaining('seen_at ='),
      expect.any(Array),
    );
  });

  it('marks only incoming messages seen within an authorized transaction', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-1',
              customer_id: customer.id,
              provider_id: 'provider-id',
              category_id: 7,
              status: 'accepted',
            },
          ],
        })
      .mockResolvedValueOnce({ rowCount: 2 })
      .mockResolvedValueOnce({ rows: [{ unread_count: 0 }] });
    const client = { query } as unknown as PoolClient;
    const database = {
      transaction: vi.fn(
        async (work: (transactionClient: PoolClient) => Promise<unknown>) =>
          work(client),
      ),
    } as unknown as DatabaseService;
    const service = new SocialService(
      database,
      { notifyUser: vi.fn() } as never as NotificationsService,
    );

    await expect(
      service.markConversationSeen(customer, 'booking-1'),
    ).resolves.toEqual({ updated: 2, unread_count: 0 });
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('seen_at = COALESCE(seen_at, NOW())'),
      ['booking-1', customer.id],
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('sender_id <> $2::uuid'),
      ['booking-1', customer.id],
    );
  });

  it('does not update chat receipts for a non-participant', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const client = { query } as unknown as PoolClient;
    const database = {
      transaction: vi.fn(
        async (work: (transactionClient: PoolClient) => Promise<unknown>) =>
          work(client),
      ),
    } as unknown as DatabaseService;
    const service = new SocialService(
      database,
      { notifyUser: vi.fn() } as never as NotificationsService,
    );

    await expect(
      service.markConversationSeen(customer, 'other-booking'),
    ).rejects.toThrow('Booking was not found for this user.');
    expect(query).toHaveBeenCalledTimes(1);
  });
});
