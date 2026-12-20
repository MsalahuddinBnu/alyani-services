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
import { Body, Controller, Get, Post, UseGuards, } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { SubmitKycDto } from './dto/submit-kyc.dto.js';
import { SocialService } from './social.service.js';
let KycController = class KycController {
    socialService;
    constructor(socialService) {
        this.socialService = socialService;
    }
    submit(user, request) {
        return this.socialService.submitKyc(user, request);
    }
    getStatus(user) {
        return this.socialService.getKycStatus(user);
    }
};
__decorate([
    Post('submit'),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, SubmitKycDto]),
    __metadata("design:returntype", void 0)
], KycController.prototype, "submit", null);
__decorate([
    Get('status'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], KycController.prototype, "getStatus", null);
KycController = __decorate([
    Controller('kyc'),
    UseGuards(JwtAuthGuard),
    __metadata("design:paramtypes", [SocialService])
], KycController);
export { KycController };
//# sourceMappingURL=kyc.controller.js.map