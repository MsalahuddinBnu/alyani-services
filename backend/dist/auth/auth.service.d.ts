import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import type { DevLoginDto } from './dto/dev-login.dto.js';
import type { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import type { RequestOtpDto } from './dto/request-otp.dto.js';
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
    user: UserProfile;
    provider_onboarding_complete: boolean;
}
export declare class AuthService {
    private readonly database;
    private readonly jwtService;
    private readonly googleTokenVerifier;
    private readonly otpChallenges;
    private readonly isDevelopmentMode;
    private readonly isProductionMode;
    private readonly isOtpBypassEnabled;
    private readonly isDevAuthBypassEnabled;
    private readonly allowedOtpPhones;
    constructor(database: DatabaseService, jwtService: JwtService, googleTokenVerifier: GoogleTokenVerifier, configService: ConfigService);
    getOptions(): {
        dev_auth_bypass: boolean;
    };
    googleSignIn(request: GoogleSignInDto): Promise<AuthResponse>;
    devLogin(request: DevLoginDto): Promise<AuthResponse>;
    requestOtp(request: RequestOtpDto): Promise<{
        success: true;
        message: string;
    }>;
    verifyOtp(request: VerifyOtpDto): Promise<AuthResponse>;
    getProfile(userId: string): Promise<UserProfile>;
    private createAuthResponse;
    private isProviderOnboardingComplete;
    private ensureProviderProfile;
    private assertRoleAndActive;
    private assertAdminOtpRole;
    private usesStatelessOtpBypass;
    private assertOtpDeliveryAvailable;
}
