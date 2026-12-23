import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CreateMessageDto } from './dto/create-message.dto.js';
import { SocialService } from './social.service.js';

@Controller('bookings/:bookingId/messages')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly socialService: SocialService) {}

  @Post()
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body() message: CreateMessageDto,
  ) {
    return this.socialService.sendMessage(user, bookingId, message);
  }

  @Get()
  getMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.socialService.getMessages(user, bookingId);
  }

  @Post('seen')
  markSeen(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.socialService.markConversationSeen(user, bookingId);
  }
}

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatReceiptsController {
  constructor(private readonly socialService: SocialService) {}

  @Get('unread-count')
  getUnreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.socialService.getUnreadChatCount(user);
  }
}
