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
import { Body, Delete, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Post, Patch, Query, UseGuards, } from '@nestjs/common';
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
import { DeleteBookingsDto } from './dto/delete-bookings.dto.js';
import { ModerateReviewDto } from './dto/moderate-review.dto.js';
let AdminController = class AdminController {
    adminService;
    constructor(adminService) {
        this.adminService = adminService;
    }
    getCategories() {
        return this.adminService.getCategories();
    }
    getProviders() {
        return this.adminService.getProviders();
    }
    getBookings() {
        return this.adminService.getBookings();
    }
    deleteBookings(user, request) {
        return this.adminService.deleteBookings(request.booking_ids, user.id);
    }
    deleteBooking(user, bookingId) {
        return this.adminService.deleteBookings([bookingId], user.id);
    }
    getCommissionSettings() {
        return this.adminService.getCommissionSettings();
    }
    updateCommissionSettings(update) {
        return this.adminService.updateCommissionSettings(update);
    }
    updateCategoryCommission(categoryId, update) {
        return this.adminService.updateCategoryCommission(categoryId, update);
    }
    updateProviderCommissionLimits(userId, update) {
        return this.adminService.updateProviderCommissionLimits(userId, update);
    }
    setProviderLock(userId, update) {
        return this.adminService.setProviderLock(userId, update.is_locked);
    }
    updateProviderSkills(userId, update) {
        return this.adminService.updateProviderSkills(userId, update.category_ids);
    }
    settleProvider(userId, payment) {
        return this.adminService.settleProvider(userId, payment);
    }
    settleAndUnlockProvider(userId, payment) {
        return this.adminService.settleAndUnlockProvider(userId, payment);
    }
    waiveBookingCommission(bookingId) {
        return this.adminService.waiveBookingCommission(bookingId);
    }
    getPendingKyc() {
        return this.adminService.getPendingKyc();
    }
    reviewKyc(recordId, review) {
        return this.adminService.reviewKyc(recordId, review);
    }
    getReviews(status) {
        return this.adminService.getReviews(status);
    }
    moderateReview(user, reviewId, moderation) {
        return this.adminService.moderateReview(reviewId, user.id, moderation);
    }
};
__decorate([
    Get('categories'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getCategories", null);
__decorate([
    Get('providers'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getProviders", null);
__decorate([
    Get('bookings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getBookings", null);
__decorate([
    Post('bookings/delete'),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, DeleteBookingsDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "deleteBookings", null);
__decorate([
    Delete('bookings/:bookingId'),
    __param(0, CurrentUser()),
    __param(1, Param('bookingId', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "deleteBooking", null);
__decorate([
    Get('commission-settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getCommissionSettings", null);
__decorate([
    Patch('commission-settings'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [UpdateCommissionSettingsDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "updateCommissionSettings", null);
__decorate([
    Patch('categories/:id/commission'),
    __param(0, Param('id', ParseIntPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, UpdateCategoryCommissionDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "updateCategoryCommission", null);
__decorate([
    Patch('providers/:userId/commission-limits'),
    __param(0, Param('userId', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, UpdateProviderCommissionLimitsDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "updateProviderCommissionLimits", null);
__decorate([
    Patch('providers/:userId/lock'),
    __param(0, Param('userId', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, SetProviderLockDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "setProviderLock", null);
__decorate([
    Patch('providers/:userId/skills'),
    __param(0, Param('userId', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, UpdateProviderSkillsDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "updateProviderSkills", null);
__decorate([
    Post('providers/:userId/settle'),
    __param(0, Param('userId', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, SettleWalletDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "settleProvider", null);
__decorate([
    Post('providers/:userId/settle-and-unlock'),
    __param(0, Param('userId', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, SettleWalletDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "settleAndUnlockProvider", null);
__decorate([
    Post('bookings/:bookingId/waive-commission'),
    __param(0, Param('bookingId', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "waiveBookingCommission", null);
__decorate([
    Get('kyc/pending'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getPendingKyc", null);
__decorate([
    Patch('kyc/:id/review'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, ReviewKycDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "reviewKyc", null);
__decorate([
    Get('reviews'),
    __param(0, Query('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "getReviews", null);
__decorate([
    Patch('reviews/:reviewId/moderation'),
    __param(0, CurrentUser()),
    __param(1, Param('reviewId', ParseUUIDPipe)),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ModerateReviewDto]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "moderateReview", null);
AdminController = __decorate([
    Controller('admin'),
    UseGuards(JwtAuthGuard, AdminOnlyGuard),
    __metadata("design:paramtypes", [AdminService])
], AdminController);
export { AdminController };
//# sourceMappingURL=admin.controller.js.map