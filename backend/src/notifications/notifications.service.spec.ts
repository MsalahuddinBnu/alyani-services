import * as webPush from 'web-push';
import { NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from './notifications.service.js';

describe('NotificationsService', () => {
  function makeConfig(values: Record<string, string | undefined>): ConfigService {
    return {
      get: (key: string) => values[key],
    } as unknown as ConfigService;
  }

  it('initializes safely without VAPID keys', () => {
    const database = { query: vi.fn() } as unknown as DatabaseService;
    const service = new NotificationsService(database, makeConfig({}));
    expect(service).toBeDefined();
  });

  it('does not throw when VAPID keys are malformed', () => {
    const database = { query: vi.fn() } as unknown as DatabaseService;
    const service = new NotificationsService(
      database,
      makeConfig({
        VAPID_PUBLIC_KEY: 'invalid-key',
        VAPID_PRIVATE_KEY: 'invalid-key',
        VAPID_SUBJECT: 'invalid-subject',
      }),
    );
    expect(service).toBeDefined();
  });

  it('initializes Web Push cleanly with valid VAPID keys and notifies safely', async () => {
    const keys = webPush.generateVAPIDKeys();
    const database = {
      query: vi.fn().mockResolvedValue({ rows: [] }),
    } as unknown as DatabaseService;
    const client = {
      query: vi.fn().mockResolvedValue({ rows: [{ id: 'notif-1' }] }),
    } as unknown as PoolClient;

    const service = new NotificationsService(
      database,
      makeConfig({
        VAPID_PUBLIC_KEY: keys.publicKey,
        VAPID_PRIVATE_KEY: keys.privateKey,
        VAPID_SUBJECT: 'mailto:support@alyaniservices.pk',
      }),
    );

    await expect(
      service.notifyUser(client, 'user-1', {
        title_en: 'Test',
        title_ur: 'ٹیسٹ',
        body_en: 'Body',
        body_ur: 'باڈی',
      }),
    ).resolves.toBeUndefined();
  });

  it.each([
    'NEW_REQUEST',
    'BOOKING_ACCEPTED',
    'COUNTER_OFFER',
    'NEW_MESSAGE',
    'KYC_APPROVED',
    'KYC_REJECTED',
  ] as const)(
    'waits for %s Web Push delivery before resolving notification creation',
    async (type) => {
      const keys = webPush.generateVAPIDKeys();
      const database = {
        query: vi.fn().mockResolvedValue({
          rows: [
            {
              id: 'subscription-1',
              endpoint: 'https://push.example/subscription',
              p256dh: 'public-key',
              auth: 'auth-key',
            },
          ],
        }),
      } as unknown as DatabaseService;
      const clientQuery = vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ id: 'notification-1' }] })
        .mockResolvedValueOnce({
          rows: [{ unread_notifications: 1, unread_chat_messages: 2 }],
        });
      const client = { query: clientQuery } as unknown as PoolClient;
      let finishPush!: () => void;
      const pushPending = new Promise<void>((resolve) => {
        finishPush = resolve;
      });
      const sendNotification = vi.fn<typeof webPush.sendNotification>();
      sendNotification.mockImplementation(async () => {
        await pushPending;
        return undefined as never;
      });
      const webPushClient = {
        setVapidDetails: vi.fn(),
        sendNotification,
      };
      const service = new NotificationsService(
        database,
        makeConfig({
          VAPID_PUBLIC_KEY: keys.publicKey,
          VAPID_PRIVATE_KEY: keys.privateKey,
        }),
        webPushClient,
      );

      let completed = false;
      const notification = service
        .notifyUser(client, 'user-1', {
          title_en: 'Account Approved!',
          title_ur: 'اکاؤنٹ منظور ہو گیا',
          body_en: 'Notification event test.',
          body_ur: 'آپ اب آن لائن ہو کر کام قبول کر سکتے ہیں۔',
          type,
        })
        .then(() => {
          completed = true;
        });

      await vi.waitFor(() => expect(sendNotification).toHaveBeenCalledOnce());
      expect(completed).toBe(false);
      finishPush();
      await notification;
      expect(completed).toBe(true);
      expect(sendNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: 'https://push.example/subscription',
        }),
        expect.stringContaining(`"type":"${type}"`),
      );
      expect(sendNotification.mock.calls[0]?.[1]).toContain(
        '"total_unread_count":3',
      );
    },
  );

  it('scopes unread counts to the authenticated user', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ unread_count: 4 }] });
    const database = { query } as unknown as DatabaseService;
    const service = new NotificationsService(database, makeConfig({}));

    await expect(service.getUnreadCount('user-1')).resolves.toEqual({
      unread_count: 4,
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('AND is_read = FALSE'),
      ['user-1'],
    );
  });

  it('only marks a notification read for its owner and preserves its first read time', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    const database = { query } as unknown as DatabaseService;
    const service = new NotificationsService(database, makeConfig({}));

    await expect(service.markRead('owner-id', 'notification-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'read_at = COALESCE(read_at, NOW())',
      ),
      ['notification-id', 'owner-id'],
    );
  });

  it('marks only one user’s notifications for a booking as read', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rowCount: 2 })
      .mockResolvedValueOnce({ rows: [{ unread_count: 1 }] });
    const database = { query } as unknown as DatabaseService;
    const service = new NotificationsService(database, makeConfig({}));

    await expect(
      service.markBookingRead('owner-id', 'booking-id'),
    ).resolves.toEqual({ updated: 2, unread_count: 1 });
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'WHERE user_id = $1::uuid\n         AND booking_id = $2::uuid',
      ),
      ['owner-id', 'booking-id'],
    );
  });

  it('keeps concurrent read requests idempotent', async () => {
    const query = vi.fn().mockResolvedValue({
        rows: [
          {
            id: 'notification-id',
            user_id: 'owner-id',
            type: 'NEW_MESSAGE',
            title: 'Message',
            body: 'Hello',
            message_id: 'message-id',
            read_at: new Date(),
            is_read: true,
            created_at: new Date(),
          },
        ],
      });
    const database = { query } as unknown as DatabaseService;
    const service = new NotificationsService(database, makeConfig({}));

    await Promise.all([
      service.markRead('owner-id', 'notification-id'),
      service.markRead('owner-id', 'notification-id'),
    ]);

    expect(query).toHaveBeenCalledTimes(2);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('COALESCE(read_at, NOW())'),
      ['notification-id', 'owner-id'],
    );
  });

  it('uses database uniqueness constraints to prevent duplicate notification records', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [{ id: 'notification-id' }] })
      .mockResolvedValueOnce({ rows: [] });
    const client = { query } as unknown as PoolClient;
    const service = new NotificationsService(
      { query: vi.fn() } as unknown as DatabaseService,
      makeConfig({}),
    );
    const content = {
      title_en: 'New Booking Message',
      title_ur: 'پیغام',
      body_en: 'Hello',
      body_ur: 'سلام',
      event_key: 'chat-msg:message-id',
      booking_id: 'booking-id',
      message_id: 'message-id',
    };

    await service.notifyUser(client, 'owner-id', content);
    await service.notifyUser(client, 'owner-id', content);

    expect(query).toHaveBeenCalledTimes(2);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'ON CONFLICT DO NOTHING',
      ),
      expect.arrayContaining(['owner-id', 'NEW_MESSAGE', 'message-id']),
    );
  });

  it('enforces 24h unseen and 30m seen notification retention and ownership-checked deletion', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rowCount: 3 });
    const service = new NotificationsService(
      { query } as unknown as DatabaseService,
      makeConfig({}),
    );

    await service.getForUser('owner-id');
    const cleanupSql = String(query.mock.calls[0]?.[0] ?? '');
    expect(cleanupSql).toContain("INTERVAL '24 hours'");
    expect(cleanupSql).toContain("INTERVAL '30 minutes'");

    await expect(
      service.deleteOne('other-user', 'notification-1'),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(service.deleteAll('owner-id')).resolves.toEqual({
      deleted: 3,
    });
  });
});
