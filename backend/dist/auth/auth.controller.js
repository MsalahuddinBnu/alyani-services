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
import { Body, Controller, Get, Post, Req, Res, UseGuards, } from '@nestjs/common';
import { CurrentUser } from './current-user.decorator.js';
import { AuthService } from './auth.service.js';
import { DevLoginDto } from './dto/dev-login.dto.js';
import { EmailLoginDto } from './dto/email-login.dto.js';
import { EmailRegisterDto } from './dto/email-register.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { RequestOtpDto } from './dto/request-otp.dto.js';
import { RequestEmailOtpDto } from './dto/request-email-otp.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { VerifyEmailOtpDto } from './dto/verify-email-otp.dto.js';
import { VerifyOtpDto } from './dto/verify-otp.dto.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE, parseCookieValue, } from './jwt.strategy.js';
let AuthController = class AuthController {
    authService;
    constructor(authService) {
        this.authService = authService;
    }
    getOptions() {
        return this.authService.getOptions();
    }
    getSession(user) {
        return this.authService.getSession(user.id);
    }
    async register(request, req) {
        return this.authService.registerWithEmail(request, req.ip);
    }
    async login(request, req, res) {
        const auth = await this.authService.loginWithEmail(request, req.headers['user-agent'], req.ip);
        this.setAuthCookies(req, res, auth);
        return auth;
    }
    forgotPassword(request, req) {
        return this.authService.forgotPassword(request, req.ip);
    }
    resetPassword(request) {
        return this.authService.resetPassword(request);
    }
    verifyEmail(token) {
        return this.authService.verifyEmail(token ?? '');
    }
    requestEmailOtp(request, req) {
        return this.authService.requestEmailOtp(request, req.ip);
    }
    async verifyEmailOtp(request, req, res) {
        const auth = await this.authService.verifyEmailOtp(request, req.headers['user-agent']);
        this.setAuthCookies(req, res, auth);
        return auth;
    }
    async refresh(body, req, res) {
        const refreshToken = parseCookieValue(req.headers.cookie, REFRESH_TOKEN_COOKIE) ??
            body?.refresh_token;
        const auth = await this.authService.refreshSession(refreshToken, req.headers['user-agent']);
        this.setAuthCookies(req, res, auth);
        return auth;
    }
    async logout(body, req, res) {
        const refreshToken = parseCookieValue(req.headers.cookie, REFRESH_TOKEN_COOKIE) ??
            body?.refresh_token;
        const result = await this.authService.logout(refreshToken);
        this.clearAuthCookies(req, res);
        return result;
    }
    async googleSignIn(request, req, res) {
        const auth = await this.authService.googleSignIn(request);
        this.setAuthCookies(req, res, auth);
        return auth;
    }
    async devLogin(request, req, res) {
        const auth = await this.authService.devLogin(request);
        this.setAuthCookies(req, res, auth);
        return auth;
    }
    requestOtp(request) {
        return this.authService.requestOtp(request);
    }
    async verifyOtp(request, req, res) {
        const auth = await this.authService.verifyOtp(request);
        this.setAuthCookies(req, res, auth);
        return auth;
    }
    isCrossSiteSecure(req) {
        const proto = req.headers['x-forwarded-proto'];
        return (process.env.NODE_ENV === 'production' ||
            req.secure ||
            proto === 'https');
    }
    setAuthCookies(req, res, auth) {
        const secure = this.isCrossSiteSecure(req);
        const sameSite = secure ? 'none' : 'lax';
        res.cookie(ACCESS_TOKEN_COOKIE, auth.access_token, {
            httpOnly: true,
            secure,
            sameSite,
            path: '/',
            maxAge: 60 * 60 * 1000,
        });
        if (auth.refresh_token) {
            res.cookie(REFRESH_TOKEN_COOKIE, auth.refresh_token, {
                httpOnly: true,
                secure,
                sameSite,
                path: '/',
                maxAge: 30 * 24 * 60 * 60 * 1000,
            });
        }
    }
    clearAuthCookies(req, res) {
        const secure = this.isCrossSiteSecure(req);
        const sameSite = secure ? 'none' : 'lax';
        res.clearCookie(ACCESS_TOKEN_COOKIE, {
            httpOnly: true,
            secure,
            sameSite,
            path: '/',
        });
        res.clearCookie(REFRESH_TOKEN_COOKIE, {
            httpOnly: true,
            secure,
            sameSite,
            path: '/',
        });
    }
};
__decorate([
    Get('options'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "getOptions", null);
__decorate([
    Get('session'),
    UseGuards(JwtAuthGuard),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "getSession", null);
__decorate([
    Post('register'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [EmailRegisterDto, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "register", null);
__decorate([
    Post('login'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [EmailLoginDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "login", null);
__decorate([
    Post('forgot-password'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ForgotPasswordDto, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "forgotPassword", null);
__decorate([
    Post('reset-password'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ResetPasswordDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "resetPassword", null);
__decorate([
    Post('verify-email'),
    __param(0, Body('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "verifyEmail", null);
__decorate([
    Post('request-email-otp'),
    __param(0, Body()),
    __param(1, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RequestEmailOtpDto, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "requestEmailOtp", null);
__decorate([
    Post('verify-email-otp'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [VerifyEmailOtpDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "verifyEmailOtp", null);
__decorate([
    Post('refresh'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RefreshTokenDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "refresh", null);
__decorate([
    Post('logout'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RefreshTokenDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
__decorate([
    Post('google'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [GoogleSignInDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "googleSignIn", null);
__decorate([
    Post('dev-login'),
    __param(0, Body()),
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [DevLoginDto, Object, Object]),
    __metadata("design:returntype", Promise)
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
    __param(1, Req()),
    __param(2, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [VerifyOtpDto, Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "verifyOtp", null);
AuthController = __decorate([
    Controller('auth'),
    __metadata("design:paramtypes", [AuthService])
], AuthController);
export { AuthController };
//# sourceMappingURL=auth.controller.js.map