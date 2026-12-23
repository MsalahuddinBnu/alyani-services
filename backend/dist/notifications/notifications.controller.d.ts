import type { Request } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { PushSubscribeDto } from './dto/push-subscribe.dto.js';
import { NotificationsService } from './notifications.service.js';
export declare class NotificationsController {
    private readonly notifications;
    constructor(notifications: NotificationsService);
    getForUser(user: AuthenticatedUser): Promise<import("./notifications.types.js").UserNotification[]>;
    getUnreadCount(user: AuthenticatedUser): Promise<{
        unread_count: number;
    }>;
    markBookingNotificationsRead(user: AuthenticatedUser, bookingId: string): Promise<{
        updated: number;
        unread_count: number;
    }>;
    markRead(user: AuthenticatedUser, notificationId: string): Promise<import("./notifications.types.js").UserNotification>;
    markAllRead(user: AuthenticatedUser): Promise<{
        updated: number;
    }>;
    subscribePush(user: AuthenticatedUser, subscription: PushSubscribeDto, req: Request): Promise<{
        success: true;
    }>;
    unsubscribePush(user: AuthenticatedUser, endpoint?: string): Promise<{
        success: true;
    }>;
    deleteAll(user: AuthenticatedUser): Promise<{
        deleted: number;
    }>;
    deleteOne(user: AuthenticatedUser, notificationId: string): Promise<{
        deleted: true;
        id: string;
    }>;
}
