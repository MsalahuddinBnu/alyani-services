import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { KycController } from './kyc.controller.js';
import {
  ChatReceiptsController,
  MessagesController,
} from './messages.controller.js';
import { SocialService } from './social.service.js';

@Module({
  imports: [AuthModule, DatabaseModule, NotificationsModule],
  controllers: [MessagesController, ChatReceiptsController, KycController],
  providers: [SocialService],
})
export class ChatAndKycModule {}
