import * as webPush from 'web-push';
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
});
