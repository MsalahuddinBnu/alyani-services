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
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards, } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PushSubscribeDto } from './dto/push-subscribe.dto.js';
import { NotificationsService } from './notifications.service.js';
let NotificationsController = class NotificationsController {
    notifications;
    constructor(notifications) {
        this.notifications = notifications;
    }
    getForUser(user) {
        return this.notifications.getForUser(user.id);
    }
    getUnreadCount(user) {
        return this.notifications.getUnreadCount(user.id);
    }
    markBookingNotificationsRead(user, bookingId) {
        return this.notifications.markBookingRead(user.id, bookingId);
    }
    markRead(user, notificationId) {
        return this.notifications.markRead(user.id, notificationId);
    }
    markAllRead(user) {
        return this.notifications.markAllRead(user.id);
    }
    subscribePush(user, subscription, req) {
        return this.notifications.savePushSubscription(user.id, subscription, req.headers['user-agent']);
    }
    unsubscribePush(user, endpoint) {
        return this.notifications.removePushSubscription(user.id, endpoint);
    }
    deleteAll(user) {
        return this.notifications.deleteAll(user.id);
    }
    deleteOne(user, notificationId) {
        return this.notifications.deleteOne(user.id, notificationId);
    }
};
__decorate([
    Get(),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "getForUser", null);
__decorate([
    Get('unread-count'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "getUnreadCount", null);
__decorate([
    Patch('bookings/:bookingId/read'),
    __param(0, CurrentUser()),
    __param(1, Param('bookingId', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "markBookingNotificationsRead", null);
__decorate([
    Patch(':id/read'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "markRead", null);
__decorate([
    Patch('read-all'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "markAllRead", null);
__decorate([
    Post('push-subscribe'),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __param(2, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, PushSubscribeDto, Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "subscribePush", null);
__decorate([
    Delete('push-unsubscribe'),
    __param(0, CurrentUser()),
    __param(1, Body('endpoint')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "unsubscribePush", null);
__decorate([
    Delete(),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "deleteAll", null);
__decorate([
    Delete(':id'),
    __param(0, CurrentUser()),
    __param(1, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "deleteOne", null);
NotificationsController = __decorate([
    Controller('notifications'),
    UseGuards(JwtAuthGuard),
    __metadata("design:paramtypes", [NotificationsService])
], NotificationsController);
export { NotificationsController };
//# sourceMappingURL=notifications.controller.js.map