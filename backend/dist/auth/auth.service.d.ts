import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import type { RequestOtpDto } from './dto/request-otp.dto.js';
import type { VerifyOtpDto } from './dto/verify-otp.dto.js';
export interface UserProfile extends QueryResultRow {
    id: string;
    phone: string;
    email: string | null;
    full_name: string;
    role: AuthRole;
    preferred_lang: string;
    is_active: boolean;
    created_at: Date;
}
export declare class AuthService {
    private readonly database;
    private readonly jwtService;
    private readonly otpChallenges;
    private readonly isDevelopmentMode;
    constructor(database: DatabaseService, jwtService: JwtService, configService: ConfigService);
    requestOtp(request: RequestOtpDto): Promise<{
        success: true;
        message: string;
    }>;
    verifyOtp(request: VerifyOtpDto): Promise<{
        access_token: string;
        user: UserProfile;
    }>;
    private assertOtpDeliveryAvailable;
}
