import { Injectable, NotFoundException } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import type {
  NotificationContent,
  UserNotification,
} from './notifications.types.js';

interface NotificationRow extends QueryResultRow, UserNotification {}

interface UserIdRow extends QueryResultRow {
  id: string;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly database: DatabaseService) {}

  async getForUser(userId: string): Promise<UserNotification[]> {
    const result = await this.database.query<NotificationRow>(
      `SELECT id, user_id, title_en, title_ur, body_en, body_ur,
              is_read, created_at
       FROM public.notifications
       WHERE user_id = $1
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
       WHERE id = $1 AND user_id = $2
       RETURNING id, user_id, title_en, title_ur, body_en, body_ur,
                 is_read, created_at`,
      [notificationId, userId],
    );
    const notification = result.rows[0];
    if (!notification) {
      throw new NotFoundException('Notification was not found for this user.');
    }
    return notification;
  }

  async notifyUser(
    client: PoolClient,
    userId: string,
    content: NotificationContent,
  ): Promise<void> {
    await client.query(
      `INSERT INTO public.notifications (
         user_id, title_en, title_ur, body_en, body_ur
       )
       VALUES ($1, $2, $3, $4, $5)`,
      [
        userId,
        content.title_en,
        content.title_ur,
        content.body_en,
        content.body_ur,
      ],
    );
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
}
