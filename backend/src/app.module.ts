import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { resolve } from 'node:path';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { ProvidersModule } from './providers/providers.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { ChatAndKycModule } from './social/chat-and-kyc.module.js';
import { WalletModule } from './wallet/wallet.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: resolve(import.meta.dirname, '../../.env'),
      isGlobal: true,
    }),
    DatabaseModule,
    AuthModule,
    BookingsModule,
    CategoriesModule,
    HealthModule,
    NotificationsModule,
    ProvidersModule,
    ReviewsModule,
    WalletModule,
    AdminModule,
    ChatAndKycModule,
  ],
})
export class AppModule {}
