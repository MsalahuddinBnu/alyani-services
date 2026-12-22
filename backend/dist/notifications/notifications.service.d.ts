import { ConfigService } from '@nestjs/config';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import type { PushSubscribeDto } from './dto/push-subscribe.dto.js';
import type { NotificationContent, UserNotification } from './notifications.types.js';
export declare class NotificationsService {
    private readonly database;
    private readonly webPushConfigured;
    private readonly webPushClient;
    constructor(database: DatabaseService, configService?: ConfigService);
    getForUser(userId: string): Promise<UserNotification[]>;
    markRead(userId: string, notificationId: string): Promise<UserNotification>;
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
