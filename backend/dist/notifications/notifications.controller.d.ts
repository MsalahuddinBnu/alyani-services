import type { AuthenticatedUser } from '../auth/auth.types.js';
import { NotificationsService } from './notifications.service.js';
export declare class NotificationsController {
    private readonly notifications;
    constructor(notifications: NotificationsService);
    getForUser(user: AuthenticatedUser): Promise<import("./notifications.types.js").UserNotification[]>;
    markRead(user: AuthenticatedUser, notificationId: string): Promise<import("./notifications.types.js").UserNotification>;
}
