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
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards, } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { ListReviewsQueryDto } from '../reviews/dto/list-reviews.dto.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import { NearbyProvidersDto } from './dto/nearby-providers.dto.js';
import { UpdateProviderStatusDto } from './dto/update-provider-status.dto.js';
import { ProviderOnboardingDto } from './dto/provider-onboarding.dto.js';
import { ProvidersService } from './providers.service.js';
let ProvidersController = class ProvidersController {
    providersService;
    reviewsService;
    constructor(providersService, reviewsService) {
        this.providersService = providersService;
        this.reviewsService = reviewsService;
    }
    completeOnboarding(user, onboarding) {
        return this.providersService.completeOnboarding(user, onboarding);
    }
    updateStatus(user, update) {
        return this.providersService.updateStatus(user, update);
    }
    getMyStatus(user) {
        return this.providersService.getMyStatus(user);
    }
    findNearby(query) {
        return this.providersService.findNearby(query);
    }
    getProviderReviews(providerId, query) {
        return this.reviewsService.getPublicProviderReviews(providerId, query);
    }
};
__decorate([
    Post('onboarding'),
    UseGuards(JwtAuthGuard),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, ProviderOnboardingDto]),
    __metadata("design:returntype", void 0)
], ProvidersController.prototype, "completeOnboarding", null);
__decorate([
    Patch('status'),
    UseGuards(JwtAuthGuard),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, UpdateProviderStatusDto]),
    __metadata("design:returntype", void 0)
], ProvidersController.prototype, "updateStatus", null);
__decorate([
    Get('me'),
    UseGuards(JwtAuthGuard),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ProvidersController.prototype, "getMyStatus", null);
__decorate([
    Get('nearby'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [NearbyProvidersDto]),
    __metadata("design:returntype", void 0)
], ProvidersController.prototype, "findNearby", null);
__decorate([
    Get(':providerId/reviews'),
    __param(0, Param('providerId', ParseUUIDPipe)),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, ListReviewsQueryDto]),
    __metadata("design:returntype", void 0)
], ProvidersController.prototype, "getProviderReviews", null);
ProvidersController = __decorate([
    Controller('providers'),
    __metadata("design:paramtypes", [ProvidersService,
        ReviewsService])
], ProvidersController);
export { ProvidersController };
//# sourceMappingURL=providers.controller.js.map