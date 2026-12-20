import type { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import type { NotificationContent, UserNotification } from './notifications.types.js';
export declare class NotificationsService {
    private readonly database;
    constructor(database: DatabaseService);
    getForUser(userId: string): Promise<UserNotification[]>;
    markRead(userId: string, notificationId: string): Promise<UserNotification>;
    notifyUser(client: PoolClient, userId: string, content: NotificationContent): Promise<void>;
    notifyAdmins(client: PoolClient, content: NotificationContent): Promise<void>;
}
