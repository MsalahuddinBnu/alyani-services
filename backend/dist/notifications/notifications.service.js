var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
let NotificationsService = class NotificationsService {
    database;
    constructor(database) {
        this.database = database;
    }
    async getForUser(userId) {
        const result = await this.database.query(`SELECT id, user_id, title_en, title_ur, body_en, body_ur,
              is_read, created_at
       FROM public.notifications
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 100`, [userId]);
        return result.rows;
    }
    async markRead(userId, notificationId) {
        const result = await this.database.query(`UPDATE public.notifications
       SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING id, user_id, title_en, title_ur, body_en, body_ur,
                 is_read, created_at`, [notificationId, userId]);
        const notification = result.rows[0];
        if (!notification) {
            throw new NotFoundException('Notification was not found for this user.');
        }
        return notification;
    }
    async notifyUser(client, userId, content) {
        await client.query(`INSERT INTO public.notifications (
         user_id, title_en, title_ur, body_en, body_ur
       )
       VALUES ($1, $2, $3, $4, $5)`, [
            userId,
            content.title_en,
            content.title_ur,
            content.body_en,
            content.body_ur,
        ]);
    }
    async notifyAdmins(client, content) {
        const admins = await client.query(`SELECT id
       FROM public.users
       WHERE role = 'admin' AND is_active = TRUE`);
        for (const admin of admins.rows) {
            await this.notifyUser(client, admin.id, content);
        }
    }
};
NotificationsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService])
], NotificationsService);
export { NotificationsService };
//# sourceMappingURL=notifications.service.js.map