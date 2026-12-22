import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PoolClient, QueryResultRow } from 'pg';
import * as webPush from 'web-push';
import { DatabaseService } from '../database/database.service.js';
import type { PushSubscribeDto } from './dto/push-subscribe.dto.js';
import type {
  NotificationContent,
  UserNotification,
} from './notifications.types.js';

interface WebPushClient {
  setVapidDetails: (
    subject: string,
    publicKey: string,
    privateKey: string,
  ) => void;
  sendNotification: typeof webPush.sendNotification;
}

function resolveWebPushClient(): WebPushClient | null {
  try {
    const mod = webPush as unknown as Partial<WebPushClient> & {
      default?: Partial<WebPushClient>;
    };
    const candidate =
      mod && typeof mod.sendNotification === 'function' ? mod : mod?.default;
    if (
      candidate &&
      typeof candidate.setVapidDetails === 'function' &&
      typeof candidate.sendNotification === 'function'
    ) {
      return candidate as WebPushClient;
    }
  } catch {
    // Guard against unexpected module interop failures in serverless runtimes
  }
  return null;
}

interface NotificationRow extends QueryResultRow, UserNotification {}

interface UserIdRow extends QueryResultRow {
  id: string;
}

interface PushSubscriptionRow extends QueryResultRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

@Injectable()
export class NotificationsService {
  private readonly webPushConfigured: boolean;
  private readonly webPushClient: WebPushClient | null;

  constructor(
    private readonly database: DatabaseService,
    configService?: ConfigService,
  ) {
    const publicKey =
      configService?.get<string>('VAPID_PUBLIC_KEY')?.trim() ??
      process.env.VAPID_PUBLIC_KEY?.trim();
    const privateKey =
      configService?.get<string>('VAPID_PRIVATE_KEY')?.trim() ??
      process.env.VAPID_PRIVATE_KEY?.trim();
    const subject =
      configService?.get<string>('VAPID_SUBJECT')?.trim() ??
      process.env.VAPID_SUBJECT?.trim() ??
      'mailto:support@alyaniservices.pk';

    this.webPushClient = resolveWebPushClient();
    if (publicKey && privateKey && this.webPushClient) {
      try {
        this.webPushClient.setVapidDetails(subject, publicKey, privateKey);
        this.webPushConfigured = true;
      } catch {
        this.webPushConfigured = false;
      }
    } else {
      this.webPushConfigured = false;
    }
  }

  async getForUser(userId: string): Promise<UserNotification[]> {
    const result = await this.database.query<NotificationRow>(
      `SELECT id, user_id, title_en, title_ur, body_en, body_ur,
              event_key, booking_id, is_read, created_at
       FROM public.notifications
       WHERE user_id = $1::uuid
       ORDER BY created_at DESC, id DESC
       LIMIT 100`,
      [userId],
    );
    return result.rows;
  }

  async markRead(
    userId: string,
    notificationId: string,
  ): Promise<UserNotification> {
    const result = await this.database.query<NotificationRow>(
      `UPDATE public.notifications
       SET is_read = TRUE
       WHERE id = $1::uuid AND user_id = $2::uuid
       RETURNING id, user_id, title_en, title_ur, body_en, body_ur,
                 event_key, booking_id, is_read, created_at`,
      [notificationId, userId],
    );
    const notification = result.rows[0];
    if (!notification) {
      throw new NotFoundException('Notification was not found for this user.');
    }
    return notification;
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.database.query(
      `UPDATE public.notifications
       SET is_read = TRUE
       WHERE user_id = $1::uuid AND is_read = FALSE`,
      [userId],
    );
    return { updated: result.rowCount ?? 0 };
  }

  async savePushSubscription(
    userId: string,
    subscription: PushSubscribeDto,
    userAgent?: string,
  ): Promise<{ success: true }> {
    await this.database.query(
      `INSERT INTO public.push_subscriptions (
         user_id, endpoint, p256dh, auth, user_agent
       )
       VALUES ($1::uuid, $2::text, $3::text, $4::text, $5::text)
       ON CONFLICT (endpoint) DO UPDATE
         SET user_id = EXCLUDED.user_id,
             p256dh = EXCLUDED.p256dh,
             auth = EXCLUDED.auth,
             user_agent = COALESCE(EXCLUDED.user_agent, public.push_subscriptions.user_agent),
             updated_at = NOW()`,
      [
        userId,
        subscription.endpoint.trim(),
        subscription.keys.p256dh.trim(),
        subscription.keys.auth.trim(),
        userAgent ?? null,
      ],
    );
    return { success: true };
  }

  async removePushSubscription(
    userId: string,
    endpoint?: string,
  ): Promise<{ success: true }> {
    if (endpoint) {
      await this.database.query(
        `DELETE FROM public.push_subscriptions
         WHERE user_id = $1::uuid AND endpoint = $2::text`,
        [userId, endpoint.trim()],
      );
    } else {
      await this.database.query(
        `DELETE FROM public.push_subscriptions
         WHERE user_id = $1::uuid`,
        [userId],
      );
    }
    return { success: true };
  }

  async notifyUser(
    client: PoolClient,
    userId: string,
    content: NotificationContent,
  ): Promise<void> {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO public.notifications (
         user_id, title_en, title_ur, body_en, body_ur, event_key, booking_id
       )
       VALUES (
         $1::uuid, $2::text, $3::text, $4::text, $5::text, $6::text, $7::uuid
       )
       ON CONFLICT (user_id, event_key) WHERE event_key IS NOT NULL
       DO NOTHING
       RETURNING id`,
      [
        userId,
        content.title_en,
        content.title_ur,
        content.body_en,
        content.body_ur,
        content.event_key ?? null,
        content.booking_id ?? null,
      ],
    );

    if (inserted.rows[0] && this.webPushConfigured) {
      // Fire-and-forget Web Push so DB transaction never fails on push errors
      void this.sendWebPushToUser(userId, content);
    }
  }

  async notifyAdmins(
    client: PoolClient,
    content: NotificationContent,
  ): Promise<void> {
    const admins = await client.query<UserIdRow>(
      `SELECT id
       FROM public.users
       WHERE role = 'admin' AND is_active = TRUE`,
    );
    for (const admin of admins.rows) {
      await this.notifyUser(client, admin.id, content);
    }
  }

  private async sendWebPushToUser(
    userId: string,
    content: NotificationContent,
  ): Promise<void> {
    if (!this.webPushConfigured || !this.webPushClient) return;
    const client = this.webPushClient;
    try {
      const subs = await this.database.query<PushSubscriptionRow>(
        `SELECT id, endpoint, p256dh, auth
         FROM public.push_subscriptions
         WHERE user_id = $1::uuid`,
        [userId],
      );
      if (!subs.rows.length) return;

      const payload = JSON.stringify({
        title: content.title_en,
        body: content.body_en,
        title_ur: content.title_ur,
        body_ur: content.body_ur,
        booking_id: content.booking_id ?? null,
      });

      await Promise.all(
        subs.rows.map(async (sub) => {
          try {
            await client.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              payload,
            );
          } catch (error: unknown) {
            const statusCode =
              typeof error === 'object' && error !== null && 'statusCode' in error
                ? Number((error as { statusCode?: number }).statusCode)
                : 0;
            if (statusCode === 404 || statusCode === 410) {
              await this.database.query(
                `DELETE FROM public.push_subscriptions WHERE id = $1::uuid`,
                [sub.id],
              );
            }
          }
        }),
      );
    } catch {
      // Non-fatal: in-app notification is already persisted
    }
  }
}
