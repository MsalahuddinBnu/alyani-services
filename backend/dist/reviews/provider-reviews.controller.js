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
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { ListReviewsQueryDto } from './dto/list-reviews.dto.js';
import { ReviewsService } from './reviews.service.js';
let ProviderReviewsController = class ProviderReviewsController {
    reviewsService;
    constructor(reviewsService) {
        this.reviewsService = reviewsService;
    }
    getSummary(user, query) {
        return this.reviewsService.getProviderSummary(user, query);
    }
};
__decorate([
    Get('summary'),
    __param(0, CurrentUser()),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, ListReviewsQueryDto]),
    __metadata("design:returntype", void 0)
], ProviderReviewsController.prototype, "getSummary", null);
ProviderReviewsController = __decorate([
    Controller('provider/reviews'),
    UseGuards(JwtAuthGuard),
    __metadata("design:paramtypes", [ReviewsService])
], ProviderReviewsController);
export { ProviderReviewsController };
//# sourceMappingURL=provider-reviews.controller.js.map