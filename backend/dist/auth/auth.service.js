var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException, } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import { GoogleTokenVerifier } from './google-token-verifier.js';
const OTP_TTL_MS = 5 * 60 * 1000;
const DEVELOPMENT_OTP = '123456';
let AuthService = class AuthService {
    database;
    jwtService;
    googleTokenVerifier;
    otpChallenges = new Map();
    isDevelopmentMode;
    isProductionMode;
    isOtpBypassEnabled;
    isDevAuthBypassEnabled;
    allowedOtpPhones;
    constructor(database, jwtService, googleTokenVerifier, configService) {
        this.database = database;
        this.jwtService = jwtService;
        this.googleTokenVerifier = googleTokenVerifier;
        const environment = configService.get('NODE_ENV') ??
            process.env.NODE_ENV ??
            'production';
        this.isDevelopmentMode =
            environment === 'development' || environment === 'test';
        this.isProductionMode = environment === 'production';
        this.isOtpBypassEnabled =
            this.isDevelopmentMode ||
                configService.get('OTP_DEV_BYPASS')?.toLowerCase() === 'true';
        this.isDevAuthBypassEnabled =
            !this.isProductionMode &&
                configService.get('DEV_AUTH_BYPASS')?.toLowerCase() === 'true';
        this.allowedOtpPhones = new Set((configService.get('OTP_DEV_ALLOWED_PHONES') ?? '')
            .split(',')
            .map((phone) => phone.trim())
            .filter(Boolean));
    }
    getOptions() {
        return { dev_auth_bypass: this.isDevAuthBypassEnabled };
    }
    async googleSignIn(request) {
        const identity = await this.googleTokenVerifier.verify(request.id_token);
        const user = await this.database.transaction(async (client) => {
            const result = await client.query(`INSERT INTO public.users (email, full_name, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
         RETURNING id, phone, email, full_name, role, preferred_lang,
                   is_active, created_at`, [identity.email, identity.fullName, request.role]);
            const profile = result.rows[0];
            if (!profile) {
                throw new Error('Google user upsert returned no profile.');
            }
            this.assertRoleAndActive(profile, request.role);
            await this.ensureProviderProfile(client, profile);
            return profile;
        });
        return this.createAuthResponse(user);
    }
    async devLogin(request) {
        if (!this.isDevAuthBypassEnabled) {
            throw new ForbiddenException('Development authentication is not enabled.');
        }
        const email = `dev-${request.role}@alyani.invalid`;
        const fullName = request.role === AuthRole.Provider ? 'Dev Provider' : 'Dev Customer';
        const user = await this.database.transaction(async (client) => {
            const result = await client.query(`INSERT INTO public.users (email, full_name, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
         RETURNING id, phone, email, full_name, role, preferred_lang,
                   is_active, created_at`, [email, fullName, request.role]);
            const profile = result.rows[0];
            if (!profile) {
                throw new Error('Development user upsert returned no profile.');
            }
            this.assertRoleAndActive(profile, request.role);
            await this.ensureProviderProfile(client, profile);
            return profile;
        });
        return this.createAuthResponse(user);
    }
    async requestOtp(request) {
        this.assertAdminOtpRole(request.role);
        this.assertOtpDeliveryAvailable(request.phone);
        const admin = await this.database.query(`SELECT id FROM public.users
       WHERE phone = $1 AND role = 'admin' AND is_active = TRUE`, [request.phone]);
        if (!admin.rows[0]) {
            throw new UnauthorizedException('Admin account is not provisioned.');
        }
        if (!this.usesStatelessOtpBypass()) {
            this.otpChallenges.set(request.phone, {
                code: DEVELOPMENT_OTP,
                role: request.role,
                expiresAt: Date.now() + OTP_TTL_MS,
            });
        }
        return {
            success: true,
            message: this.usesStatelessOtpBypass()
                ? 'OTP sent (use 123456 for allowlisted test phones)'
                : 'OTP sent (use 123456 in dev)',
        };
    }
    async verifyOtp(request) {
        this.assertAdminOtpRole(request.role);
        this.assertOtpDeliveryAvailable(request.phone);
        const challenge = this.usesStatelessOtpBypass()
            ? {
                code: DEVELOPMENT_OTP,
                role: request.role,
                expiresAt: Date.now() + OTP_TTL_MS,
            }
            : this.otpChallenges.get(request.phone);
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
         RETURNING id, phone, email, full_name, role, preferred_lang,
                   is_active, created_at`, [request.phone, request.role, request.full_name.trim()]);
            const profile = result.rows[0];
            if (!profile) {
                throw new Error('Admin user upsert returned no profile.');
            }
            this.assertRoleAndActive(profile, request.role);
            return profile;
        });
        this.otpChallenges.delete(request.phone);
        return this.createAuthResponse(user);
    }
    async getProfile(userId) {
        const result = await this.database.query(`SELECT id, phone, email, full_name, role, preferred_lang, is_active, created_at
       FROM public.users WHERE id = $1`, [userId]);
        const profile = result.rows[0];
        if (!profile) {
            throw new NotFoundException('User profile not found.');
        }
        return profile;
    }
    async createAuthResponse(user) {
        const payload = {
            sub: user.id,
            phone: user.phone,
            role: user.role,
        };
        const providerOnboardingComplete = user.role !== AuthRole.Provider ||
            (await this.isProviderOnboardingComplete(user.id));
        return {
            access_token: await this.jwtService.signAsync(payload),
            user,
            provider_onboarding_complete: providerOnboardingComplete,
        };
    }
    async isProviderOnboardingComplete(userId) {
        const result = await this.database.query(`SELECT onboarding_complete
       FROM public.provider_profiles
       WHERE user_id = $1`, [userId]);
        return result.rows[0]?.onboarding_complete === true;
    }
    async ensureProviderProfile(client, profile) {
        if (profile.role === AuthRole.Provider) {
            await client.query(`INSERT INTO public.provider_profiles (user_id)
         VALUES ($1)
         ON CONFLICT (user_id) DO NOTHING`, [profile.id]);
        }
    }
    assertRoleAndActive(user, requestedRole) {
        if (user.role !== requestedRole) {
            throw new ConflictException('This Google account is registered with a different role.');
        }
        if (!user.is_active) {
            throw new ForbiddenException('This account is inactive.');
        }
    }
    assertAdminOtpRole(role) {
        if (role !== AuthRole.Admin) {
            throw new BadRequestException('Customer and provider accounts must use Google sign-in.');
        }
    }
    usesStatelessOtpBypass() {
        return this.isProductionMode && this.isOtpBypassEnabled;
    }
    assertOtpDeliveryAvailable(phone) {
        if (!this.isOtpBypassEnabled) {
            throw new ServiceUnavailableException('OTP delivery is not configured for this environment.');
        }
        if (this.usesStatelessOtpBypass() && !this.allowedOtpPhones.has(phone)) {
            throw new ForbiddenException('Development OTP bypass is limited to configured test phone numbers.');
        }
    }
};
AuthService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService,
        JwtService,
        GoogleTokenVerifier,
        ConfigService])
], AuthService);
export { AuthService };
//# sourceMappingURL=auth.service.js.map