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
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards, } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CreateMessageDto } from './dto/create-message.dto.js';
import { SocialService } from './social.service.js';
let MessagesController = class MessagesController {
    socialService;
    constructor(socialService) {
        this.socialService = socialService;
    }
    sendMessage(user, bookingId, message) {
        return this.socialService.sendMessage(user, bookingId, message);
    }
    getMessages(user, bookingId) {
        return this.socialService.getMessages(user, bookingId);
    }
    markSeen(user, bookingId) {
        return this.socialService.markConversationSeen(user, bookingId);
    }
};
__decorate([
    Post(),
    __param(0, CurrentUser()),
    __param(1, Param('bookingId', ParseUUIDPipe)),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, CreateMessageDto]),
    __metadata("design:returntype", void 0)
], MessagesController.prototype, "sendMessage", null);
__decorate([
    Get(),
    __param(0, CurrentUser()),
    __param(1, Param('bookingId', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MessagesController.prototype, "getMessages", null);
__decorate([
    Post('seen'),
    __param(0, CurrentUser()),
    __param(1, Param('bookingId', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MessagesController.prototype, "markSeen", null);
MessagesController = __decorate([
    Controller('bookings/:bookingId/messages'),
    UseGuards(JwtAuthGuard),
    __metadata("design:paramtypes", [SocialService])
], MessagesController);
export { MessagesController };
let ChatReceiptsController = class ChatReceiptsController {
    socialService;
    constructor(socialService) {
        this.socialService = socialService;
    }
    getUnreadCount(user) {
        return this.socialService.getUnreadChatCount(user);
    }
};
__decorate([
    Get('unread-count'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ChatReceiptsController.prototype, "getUnreadCount", null);
ChatReceiptsController = __decorate([
    Controller('chat'),
    UseGuards(JwtAuthGuard),
    __metadata("design:paramtypes", [SocialService])
], ChatReceiptsController);
export { ChatReceiptsController };
//# sourceMappingURL=messages.controller.js.map