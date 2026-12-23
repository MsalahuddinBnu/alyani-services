import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import type { DevLoginDto } from './dto/dev-login.dto.js';
import type { EmailLoginDto } from './dto/email-login.dto.js';
import type { EmailRegisterDto } from './dto/email-register.dto.js';
import type { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import type { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import type { RequestOtpDto } from './dto/request-otp.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import type { VerifyOtpDto } from './dto/verify-otp.dto.js';
import { GoogleTokenVerifier } from './google-token-verifier.js';
export interface UserProfile extends QueryResultRow {
    id: string;
    phone: string | null;
    email: string | null;
    full_name: string;
    role: AuthRole;
    preferred_lang: string;
    is_active: boolean;
    created_at: Date;
}
export interface AuthResponse {
    access_token: string;
    refresh_token?: string;
    user: UserProfile;
    provider_onboarding_complete: boolean;
}
export declare class AuthService {
    private readonly database;
    private readonly jwtService;
    private readonly googleTokenVerifier;
    private readonly otpChallenges;
    private readonly rateLimits;
    private readonly isDevelopmentMode;
    private readonly isProductionMode;
    private readonly isOtpBypassEnabled;
    private readonly isDevAuthBypassEnabled;
    private readonly allowedOtpPhones;
    private readonly vapidPublicKey;
    private readonly smtpHost;
    private readonly smtpPort;
    private readonly smtpUser;
    private readonly smtpPass;
    private readonly smtpFrom;
    private readonly smtpSecure;
    private emailTransport;
    constructor(database: DatabaseService, jwtService: JwtService, googleTokenVerifier: GoogleTokenVerifier, configService: ConfigService);
    getOptions(): {
        dev_auth_bypass: boolean;
        web_push_public_key: string | null;
    };
    registerWithEmail(request: EmailRegisterDto, clientIp?: string): Promise<{
        success: true;
        message: string;
    }>;
    loginWithEmail(request: EmailLoginDto, userAgent?: string, clientIp?: string): Promise<AuthResponse>;
    forgotPassword(request: ForgotPasswordDto, clientIp?: string): Promise<{
        success: true;
        message: string;
        dev_reset_token?: string;
    }>;
    resetPassword(request: ResetPasswordDto): Promise<{
        success: boolean;
        message: string;
    }>;
    verifyEmail(token: string): Promise<{
        success: boolean;
    }>;
    requestEmailOtp(request: {
        email: string;
    }, clientIp?: string): Promise<{
        success: true;
        message: string;
    }>;
    verifyEmailOtp(request: {
        email: string;
        otp: string;
    }, userAgent?: string): Promise<AuthResponse>;
    getSession(userId: string): Promise<{
        user: UserProfile;
        provider_onboarding_complete: boolean;
    }>;
    refreshSession(refreshToken: string | null | undefined, userAgent?: string): Promise<AuthResponse>;
    logout(refreshToken?: string | null): Promise<{
        success: true;
    }>;
    googleSignIn(request: GoogleSignInDto): Promise<AuthResponse>;
    devLogin(request: DevLoginDto): Promise<AuthResponse>;
    requestOtp(request: RequestOtpDto): Promise<{
        success: true;
        message: string;
    }>;
    verifyOtp(request: VerifyOtpDto): Promise<AuthResponse>;
    getProfile(userId: string): Promise<UserProfile>;
    private createAuthResponse;
    private assertNotRateLimited;
    private recordRateLimitAttempt;
    private isProviderOnboardingComplete;
    private ensureProviderProfile;
    private assertRoleAndActive;
    private assertAdminOtpRole;
    private usesStatelessOtpBypass;
    private assertOtpDeliveryAvailable;
    private assertEmailAllowed;
    private getEmailTransport;
    private sendEmailOtp;
    private matchesOtpHash;
    private normalizePakistanPhone;
}
