import { ConfigService } from '@nestjs/config';
import type { PoolClient } from 'pg';
import * as webPush from 'web-push';
import { DatabaseService } from '../database/database.service.js';
import type { PushSubscribeDto } from './dto/push-subscribe.dto.js';
import type { NotificationContent, UserNotification } from './notifications.types.js';
interface WebPushClient {
    setVapidDetails: (subject: string, publicKey: string, privateKey: string) => void;
    sendNotification: typeof webPush.sendNotification;
}
export declare class NotificationsService {
    private readonly database;
    private readonly logger;
    private readonly webPushConfigured;
    private readonly webPushClient;
    constructor(database: DatabaseService, configService?: ConfigService, webPushClientOverride?: WebPushClient);
    getForUser(userId: string): Promise<UserNotification[]>;
    getUnreadCount(userId: string): Promise<{
        unread_count: number;
    }>;
    deleteOne(userId: string, notificationId: string): Promise<{
        deleted: true;
        id: string;
    }>;
    deleteAll(userId: string): Promise<{
        deleted: number;
    }>;
    markRead(userId: string, notificationId: string): Promise<UserNotification>;
    markBookingRead(userId: string, bookingId: string): Promise<{
        updated: number;
        unread_count: number;
    }>;
    markAllRead(userId: string): Promise<{
        updated: number;
    }>;
    savePushSubscription(userId: string, subscription: PushSubscribeDto, userAgent?: string): Promise<{
        success: true;
    }>;
    removePushSubscription(userId: string, endpoint?: string): Promise<{
        success: true;
    }>;
    notifyUser(client: PoolClient, userId: string, content: NotificationContent): Promise<void>;
    notifyAdmins(client: PoolClient, content: NotificationContent): Promise<void>;
    private sendWebPushToUser;
}
export {};
