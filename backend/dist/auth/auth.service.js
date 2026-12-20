var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ConflictException, ForbiddenException, Injectable, ServiceUnavailableException, UnauthorizedException, } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
const OTP_TTL_MS = 5 * 60 * 1000;
const DEVELOPMENT_OTP = '123456';
let AuthService = class AuthService {
    database;
    jwtService;
    otpChallenges = new Map();
    isDevelopmentMode;
    constructor(database, jwtService, configService) {
        this.database = database;
        this.jwtService = jwtService;
        const environment = configService.get('NODE_ENV') ??
            process.env.NODE_ENV ??
            'production';
        this.isDevelopmentMode =
            environment === 'development' || environment === 'test';
    }
    async requestOtp(request) {
        this.assertOtpDeliveryAvailable();
        if (request.role === AuthRole.Admin) {
            const admin = await this.database.query(`SELECT id FROM public.users
         WHERE phone = $1 AND role = 'admin' AND is_active = TRUE`, [request.phone]);
            if (!admin.rows[0]) {
                throw new UnauthorizedException('Admin account is not provisioned.');
            }
        }
        this.otpChallenges.set(request.phone, {
            code: DEVELOPMENT_OTP,
            role: request.role,
            expiresAt: Date.now() + OTP_TTL_MS,
        });
        return {
            success: true,
            message: 'OTP sent (use 123456 in dev)',
        };
    }
    async verifyOtp(request) {
        this.assertOtpDeliveryAvailable();
        const challenge = this.otpChallenges.get(request.phone);
        if (!challenge ||
            challenge.expiresAt < Date.now() ||
            challenge.role !== request.role ||
            challenge.code !== request.otp) {
            throw new UnauthorizedException('Invalid or expired OTP.');
        }
        const user = await this.database.transaction(async (client) => {
            const result = await client.query(`INSERT INTO public.users (phone, role, full_name)
         VALUES ($1, $2, $3)
         ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone
         RETURNING id, phone, email, full_name, role, preferred_lang, is_active, created_at`, [request.phone, request.role, request.full_name.trim()]);
            const profile = result.rows[0];
            if (!profile) {
                throw new Error('User upsert returned no profile.');
            }
            if (profile.role !== request.role) {
                throw new ConflictException('This phone number is registered with a different role.');
            }
            if (!profile.is_active) {
                throw new ForbiddenException('This account is inactive.');
            }
            if (request.role === AuthRole.Provider) {
                await client.query(`INSERT INTO public.provider_profiles (user_id)
           VALUES ($1)
           ON CONFLICT (user_id) DO NOTHING`, [profile.id]);
            }
            return profile;
        });
        this.otpChallenges.delete(request.phone);
        const payload = {
            sub: user.id,
            phone: user.phone,
            role: user.role,
        };
        return {
            access_token: await this.jwtService.signAsync(payload),
            user,
        };
    }
    assertOtpDeliveryAvailable() {
        if (!this.isDevelopmentMode) {
            throw new ServiceUnavailableException('OTP delivery is not configured for this environment.');
        }
    }
};
AuthService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService,
        JwtService,
        ConfigService])
], AuthService);
export { AuthService };
//# sourceMappingURL=auth.service.js.map