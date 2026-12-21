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
import { Body, Controller, Get, Post } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import { DevLoginDto } from './dto/dev-login.dto.js';
import { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
let AuthController = class AuthController {
    authService;
    constructor(authService) {
        this.authService = authService;
    }
    getOptions() {
        return this.authService.getOptions();
    }
    googleSignIn(request) {
        return this.authService.googleSignIn(request);
    }
    devLogin(request) {
        return this.authService.devLogin(request);
    }
    requestOtp(request) {
        return this.authService.requestOtp(request);
    }
    verifyOtp(request) {
        return this.authService.verifyOtp(request);
    }
};
__decorate([
    Get('options'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "getOptions", null);
__decorate([
    Post('google'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [GoogleSignInDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "googleSignIn", null);
__decorate([
    Post('dev-login'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [DevLoginDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "devLogin", null);
__decorate([
    Post('request-otp'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RequestOtpDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "requestOtp", null);
__decorate([
    Post('verify-otp'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [VerifyOtpDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "verifyOtp", null);
AuthController = __decorate([
    Controller('auth'),
    __metadata("design:paramtypes", [AuthService])
], AuthController);
export { AuthController };
//# sourceMappingURL=auth.controller.js.map