import {
  Body,
  Delete,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminOnlyGuard } from '../auth/admin-only.guard.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AdminService } from './admin.service.js';
import { ReviewKycDto } from './dto/review-kyc.dto.js';
import { UpdateCategoryCommissionDto } from './dto/update-category-commission.dto.js';
import { UpdateCommissionSettingsDto } from './dto/update-commission-settings.dto.js';
import { UpdateProviderCommissionLimitsDto } from './dto/update-provider-commission-limits.dto.js';
import { SetProviderLockDto } from './dto/set-provider-lock.dto.js';
import { UpdateProviderSkillsDto } from './dto/update-provider-skills.dto.js';
import { SettleWalletDto } from '../wallet/dto/settle-wallet.dto.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { DeleteBookingsDto } from './dto/delete-bookings.dto.js';
import { ModerateReviewDto } from './dto/moderate-review.dto.js';

@Controller('admin')
@UseGuards(JwtAuthGuard, AdminOnlyGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('categories')
  getCategories() {
    return this.adminService.getCategories();
  }

  @Get('providers')
  getProviders() {
    return this.adminService.getProviders();
  }

  @Get('bookings')
  getBookings() {
    return this.adminService.getBookings();
  }

  @Post('bookings/delete')
  deleteBookings(
    @CurrentUser() user: AuthenticatedUser,
    @Body() request: DeleteBookingsDto,
  ) {
    return this.adminService.deleteBookings(request.booking_ids, user.id);
  }

  @Delete('bookings/:bookingId')
  deleteBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.adminService.deleteBookings([bookingId], user.id);
  }

  @Get('commission-settings')
  getCommissionSettings() {
    return this.adminService.getCommissionSettings();
  }

  @Patch('commission-settings')
  updateCommissionSettings(@Body() update: UpdateCommissionSettingsDto) {
    return this.adminService.updateCommissionSettings(update);
  }

  @Patch('categories/:id/commission')
  updateCategoryCommission(
    @Param('id', ParseIntPipe) categoryId: number,
    @Body() update: UpdateCategoryCommissionDto,
  ) {
    return this.adminService.updateCategoryCommission(categoryId, update);
  }

  @Patch('providers/:userId/commission-limits')
  updateProviderCommissionLimits(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() update: UpdateProviderCommissionLimitsDto,
  ) {
    return this.adminService.updateProviderCommissionLimits(userId, update);
  }

  @Patch('providers/:userId/lock')
  setProviderLock(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() update: SetProviderLockDto,
  ) {
    return this.adminService.setProviderLock(userId, update.is_locked);
  }

  @Patch('providers/:userId/skills')
  updateProviderSkills(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() update: UpdateProviderSkillsDto,
  ) {
    return this.adminService.updateProviderSkills(
      userId,
      update.category_ids,
    );
  }

  @Post('providers/:userId/settle')
  settleProvider(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() payment: SettleWalletDto,
  ) {
    return this.adminService.settleProvider(userId, payment);
  }

  @Post('providers/:userId/settle-and-unlock')
  settleAndUnlockProvider(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() payment: SettleWalletDto,
  ) {
    return this.adminService.settleAndUnlockProvider(userId, payment);
  }

  @Post('bookings/:bookingId/waive-commission')
  waiveBookingCommission(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.adminService.waiveBookingCommission(bookingId);
  }

  @Get('kyc/pending')
  getPendingKyc() {
    return this.adminService.getPendingKyc();
  }

  @Patch('kyc/:id/review')
  reviewKyc(
    @Param('id', ParseUUIDPipe) recordId: string,
    @Body() review: ReviewKycDto,
  ) {
    return this.adminService.reviewKyc(recordId, review);
  }

  @Get('reviews')
  getReviews(@Query('status') status?: string) {
    return this.adminService.getReviews(status);
  }

  @Patch('reviews/:reviewId/moderation')
  moderateReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reviewId', ParseUUIDPipe) reviewId: string,
    @Body() moderation: ModerateReviewDto,
  ) {
    return this.adminService.moderateReview(reviewId, user.id, moderation);
  }
}
