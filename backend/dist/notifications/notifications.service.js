var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var NotificationsService_1;
import { Injectable, Logger, NotFoundException, Optional, } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webPush from 'web-push';
import { DatabaseService } from '../database/database.service.js';
function resolveWebPushClient() {
    try {
        const mod = webPush;
        const candidate = mod && typeof mod.sendNotification === 'function' ? mod : mod?.default;
        if (candidate &&
            typeof candidate.setVapidDetails === 'function' &&
            typeof candidate.sendNotification === 'function') {
            return candidate;
        }
    }
    catch {
    }
    return null;
}
function resolveNotificationType(content) {
    if (content.type)
        return content.type;
    if (content.event_key?.startsWith('chat-msg:'))
        return 'NEW_MESSAGE';
    if (content.event_key?.startsWith('booking-accepted:') ||
        content.event_key?.startsWith('bid-accepted:') ||
        content.title_en.toLowerCase().includes('accepted')) {
        return 'BOOKING_ACCEPTED';
    }
    if (content.event_key?.startsWith('new-bid:') ||
        content.title_en.toLowerCase().includes('offer') ||
        content.title_en.toLowerCase().includes('quote')) {
        return 'COUNTER_OFFER';
    }
    return 'NEW_REQUEST';
}
let NotificationsService = NotificationsService_1 = class NotificationsService {
    database;
    logger = new Logger(NotificationsService_1.name);
    webPushConfigured;
    webPushClient;
    constructor(database, configService, webPushClientOverride) {
        this.database = database;
        const publicKey = configService?.get('VAPID_PUBLIC_KEY')?.trim() ??
            process.env.VAPID_PUBLIC_KEY?.trim();
        const privateKey = configService?.get('VAPID_PRIVATE_KEY')?.trim() ??
            process.env.VAPID_PRIVATE_KEY?.trim();
        const subject = configService?.get('VAPID_SUBJECT')?.trim() ??
            process.env.VAPID_SUBJECT?.trim() ??
            'mailto:support@alyaniservices.pk';
        this.webPushClient = webPushClientOverride ?? resolveWebPushClient();
        if (publicKey && privateKey && this.webPushClient) {
            try {
                this.webPushClient.setVapidDetails(subject, publicKey, privateKey);
                this.webPushConfigured = true;
            }
            catch (error) {
                this.webPushConfigured = false;
                this.logger.error('Web Push is unavailable because the VAPID configuration is invalid.', error instanceof Error ? error.stack : String(error));
            }
        }
        else {
            this.webPushConfigured = false;
            this.logger.warn('Web Push is unavailable because VAPID keys or the web-push client are missing.');
        }
    }
    async getForUser(userId) {
        const result = await this.database.query(`WITH expired_cleanup AS (
         DELETE FROM public.notifications
         WHERE user_id = $1::uuid
           AND (
             (read_at IS NULL AND is_read = FALSE AND created_at <= NOW() - INTERVAL '24 hours')
             OR (read_at IS NOT NULL AND read_at <= NOW() - INTERVAL '30 minutes')
           )
       )
       SELECT id, user_id, title_en, title_ur, body_en, body_ur,
              type, title, body, event_key, booking_id, message_id,
              read_at, is_read, created_at
       FROM public.notifications
       WHERE user_id = $1::uuid
         AND (
           (read_at IS NULL AND is_read = FALSE AND created_at > NOW() - INTERVAL '24 hours')
           OR (read_at IS NOT NULL AND read_at > NOW() - INTERVAL '30 minutes')
         )
       ORDER BY created_at DESC, id DESC
       LIMIT 100`, [userId]);
        return result.rows;
    }
    async getUnreadCount(userId) {
        const result = await this.database.query(`WITH expired_cleanup AS (
         DELETE FROM public.notifications
         WHERE user_id = $1::uuid
           AND (
             (read_at IS NULL AND is_read = FALSE AND created_at <= NOW() - INTERVAL '24 hours')
             OR (read_at IS NOT NULL AND read_at <= NOW() - INTERVAL '30 minutes')
           )
       )
       SELECT COUNT(*)::int AS unread_count
       FROM public.notifications
       WHERE user_id = $1::uuid
         AND is_read = FALSE
         AND read_at IS NULL
         AND created_at > NOW() - INTERVAL '24 hours'`, [userId]);
        return { unread_count: result.rows[0]?.unread_count ?? 0 };
    }
    async deleteOne(userId, notificationId) {
        const result = await this.database.query(`DELETE FROM public.notifications
       WHERE id = $1::uuid AND user_id = $2::uuid
       RETURNING id`, [notificationId, userId]);
        if (!result.rows[0]) {
            throw new NotFoundException('Notification was not found for this user.');
        }
        return { deleted: true, id: notificationId };
    }
    async deleteAll(userId) {
        const result = await this.database.query(`DELETE FROM public.notifications
       WHERE user_id = $1::uuid`, [userId]);
        return { deleted: result.rowCount ?? 0 };
    }
    async markRead(userId, notificationId) {
        const result = await this.database.query(`UPDATE public.notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
       WHERE id = $1::uuid AND user_id = $2::uuid
       RETURNING id, user_id, type, title, body, title_en, title_ur,
                 body_en, body_ur, event_key, booking_id, message_id,
                 read_at, is_read, created_at`, [notificationId, userId]);
        const notification = result.rows[0];
        if (!notification) {
            throw new NotFoundException('Notification was not found for this user.');
        }
        return notification;
    }
    async markBookingRead(userId, bookingId) {
        const updated = await this.database.query(`UPDATE public.notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
       WHERE user_id = $1::uuid
         AND booking_id = $2::uuid
         AND is_read = FALSE
         AND read_at IS NULL`, [userId, bookingId]);
        return {
            updated: updated.rowCount ?? 0,
            ...(await this.getUnreadCount(userId)),
        };
    }
    async markAllRead(userId) {
        const result = await this.database.query(`UPDATE public.notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
       WHERE user_id = $1::uuid
         AND (is_read = FALSE OR read_at IS NULL)`, [userId]);
        return { updated: result.rowCount ?? 0 };
    }
    async savePushSubscription(userId, subscription, userAgent) {
        await this.database.query(`INSERT INTO public.push_subscriptions (
         user_id, endpoint, p256dh, auth, user_agent
       )
       VALUES ($1::uuid, $2::text, $3::text, $4::text, $5::text)
       ON CONFLICT (endpoint) DO UPDATE
         SET user_id = EXCLUDED.user_id,
             p256dh = EXCLUDED.p256dh,
             auth = EXCLUDED.auth,
             user_agent = COALESCE(EXCLUDED.user_agent, public.push_subscriptions.user_agent),
             updated_at = NOW()`, [
            userId,
            subscription.endpoint.trim(),
            subscription.keys.p256dh.trim(),
            subscription.keys.auth.trim(),
            userAgent ?? null,
        ]);
        return { success: true };
    }
    async removePushSubscription(userId, endpoint) {
        if (endpoint) {
            await this.database.query(`DELETE FROM public.push_subscriptions
         WHERE user_id = $1::uuid AND endpoint = $2::text`, [userId, endpoint.trim()]);
        }
        else {
            await this.database.query(`DELETE FROM public.push_subscriptions
         WHERE user_id = $1::uuid`, [userId]);
        }
        return { success: true };
    }
    async notifyUser(client, userId, content) {
        const type = resolveNotificationType(content);
        const inserted = await client.query(`INSERT INTO public.notifications (
         user_id, title_en, title_ur, body_en, body_ur,
         type, title, body, event_key, booking_id, message_id
       )
       VALUES (
         $1::uuid, $2::text, $3::text, $4::text, $5::text,
         $6::text, $7::text, $8::text, $9::text, $10::uuid, $11::uuid
       )
       ON CONFLICT DO NOTHING
       RETURNING id`, [
            userId,
            content.title_en,
            content.title_ur,
            content.body_en,
            content.body_ur,
            type,
            content.title_en,
            content.body_en,
            content.event_key ?? null,
            content.booking_id ?? null,
            content.message_id ?? null,
        ]);
        if (inserted.rows[0] && this.webPushConfigured) {
            const counts = await client.query(`SELECT
           (SELECT COUNT(*)::int
            FROM public.notifications
            WHERE user_id = $1::uuid
              AND is_read = FALSE
              AND read_at IS NULL
              AND created_at > NOW() - INTERVAL '24 hours') AS unread_notifications,
           (SELECT COUNT(*)::int
            FROM public.messages AS message
            JOIN public.bookings AS booking
              ON booking.id = message.booking_id
            WHERE message.sender_id <> $1::uuid
              AND message.seen_at IS NULL
              AND (
                booking.customer_id = $1::uuid
                OR booking.provider_id = $1::uuid
                OR EXISTS (
                  SELECT 1
                  FROM public.booking_provider_requests AS request
                  WHERE request.booking_id = booking.id
                    AND request.provider_id = $1::uuid
                    AND request.status IN ('pending', 'accepted')
                )
              )) AS unread_chat_messages`, [userId]);
            const unreadNotifications = counts.rows[0]?.unread_notifications ?? 0;
            const unreadChatMessages = counts.rows[0]?.unread_chat_messages ?? 0;
            await this.sendWebPushToUser(userId, inserted.rows[0].id, type, unreadNotifications, unreadChatMessages, content);
        }
    }
    async notifyAdmins(client, content) {
        const admins = await client.query(`SELECT id
       FROM public.users
       WHERE role = 'admin' AND is_active = TRUE`);
        for (const admin of admins.rows) {
            await this.notifyUser(client, admin.id, content);
        }
    }
    async sendWebPushToUser(userId, notificationId, type, unreadNotifications, unreadChatMessages, content) {
        if (!this.webPushConfigured || !this.webPushClient)
            return;
        const client = this.webPushClient;
        let subscriptions;
        try {
            subscriptions = await this.database.query(`SELECT id, endpoint, p256dh, auth
         FROM public.push_subscriptions
         WHERE user_id = $1::uuid`, [userId]);
        }
        catch (error) {
            this.logger.error(`Could not load Web Push subscriptions for notification ${notificationId}.`, error instanceof Error ? error.stack : String(error));
            return;
        }
        if (!subscriptions.rows.length)
            return;
        const payload = JSON.stringify({
            id: notificationId,
            notification_id: notificationId,
            type,
            title: content.title_en,
            body: content.body_en,
            title_ur: content.title_ur,
            body_ur: content.body_ur,
            booking_id: content.booking_id ?? null,
            message_id: content.message_id ?? null,
            unread_count: unreadNotifications,
            unread_chat_count: unreadChatMessages,
            total_unread_count: unreadNotifications + unreadChatMessages,
        });
        await Promise.all(subscriptions.rows.map(async (subscription) => {
            try {
                await client.sendNotification({
                    endpoint: subscription.endpoint,
                    keys: { p256dh: subscription.p256dh, auth: subscription.auth },
                }, payload);
            }
            catch (error) {
                const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error
                    ? Number(error.statusCode)
                    : 0;
                if (statusCode === 404 || statusCode === 410) {
                    try {
                        await this.database.query(`DELETE FROM public.push_subscriptions WHERE id = $1::uuid`, [subscription.id]);
                    }
                    catch (deleteError) {
                        this.logger.error(`Could not remove expired Web Push subscription ${subscription.id}.`, deleteError instanceof Error
                            ? deleteError.stack
                            : String(deleteError));
                    }
                    return;
                }
                this.logger.error(`Web Push delivery failed for subscription ${subscription.id}.`, error instanceof Error ? error.stack : String(error));
            }
        }));
    }
};
NotificationsService = NotificationsService_1 = __decorate([
    Injectable(),
    __param(2, Optional()),
    __metadata("design:paramtypes", [DatabaseService,
        ConfigService, Object])
], NotificationsService);
export { NotificationsService };
//# sourceMappingURL=notifications.service.js.map