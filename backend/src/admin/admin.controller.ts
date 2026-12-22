import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { AdminOnlyGuard } from '../auth/admin-only.guard.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AdminService } from './admin.service.js';
import { ReviewKycDto } from './dto/review-kyc.dto.js';
import { UpdateCategoryCommissionDto } from './dto/update-category-commission.dto.js';
import { UpdateCommissionSettingsDto } from './dto/update-commission-settings.dto.js';
import { UpdateProviderCommissionLimitsDto } from './dto/update-provider-commission-limits.dto.js';
import { SettleWalletDto } from '../wallet/dto/settle-wallet.dto.js';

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

  @Post('providers/:userId/settle')
  settleProvider(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() payment: SettleWalletDto,
  ) {
    return this.adminService.settleProvider(userId, payment);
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
}
