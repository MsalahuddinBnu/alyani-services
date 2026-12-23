import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PushSubscribeDto } from './dto/push-subscribe.dto.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  getForUser(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.getForUser(user.id);
  }

  @Get('unread-count')
  getUnreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.getUnreadCount(user.id);
  }

  @Patch('bookings/:bookingId/read')
  markBookingNotificationsRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.notifications.markBookingRead(user.id, bookingId);
  }

  @Patch(':id/read')
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) notificationId: string,
  ) {
    return this.notifications.markRead(user.id, notificationId);
  }

  @Patch('read-all')
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.markAllRead(user.id);
  }

  @Post('push-subscribe')
  subscribePush(
    @CurrentUser() user: AuthenticatedUser,
    @Body() subscription: PushSubscribeDto,
    @Req() req: Request,
  ) {
    return this.notifications.savePushSubscription(
      user.id,
      subscription,
      req.headers['user-agent'],
    );
  }

  @Delete('push-unsubscribe')
  unsubscribePush(
    @CurrentUser() user: AuthenticatedUser,
    @Body('endpoint') endpoint?: string,
  ) {
    return this.notifications.removePushSubscription(user.id, endpoint);
  }

  @Delete()
  deleteAll(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.deleteAll(user.id);
  }

  @Delete(':id')
  deleteOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) notificationId: string,
  ) {
    return this.notifications.deleteOne(user.id, notificationId);
  }
}
