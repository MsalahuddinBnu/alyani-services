import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import type { AuthTokenPayload } from './auth.types.js';
import type { RequestOtpDto } from './dto/request-otp.dto.js';
import type { VerifyOtpDto } from './dto/verify-otp.dto.js';

const OTP_TTL_MS = 5 * 60 * 1000;
const DEVELOPMENT_OTP = '123456';

interface OtpChallenge {
  code: string;
  role: AuthRole;
  expiresAt: number;
}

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

interface AdminUserRow extends QueryResultRow {
  id: string;
}

@Injectable()
export class AuthService {
  private readonly otpChallenges = new Map<string, OtpChallenge>();
  private readonly isDevelopmentMode: boolean;
  private readonly isProductionMode: boolean;
  private readonly isOtpBypassEnabled: boolean;
  private readonly allowedOtpPhones: Set<string>;

  constructor(
    private readonly database: DatabaseService,
    private readonly jwtService: JwtService,
    configService: ConfigService,
  ) {
    const environment =
      configService.get<string>('NODE_ENV') ??
      process.env.NODE_ENV ??
      'production';
    this.isDevelopmentMode =
      environment === 'development' || environment === 'test';
    this.isProductionMode = environment === 'production';
    this.isOtpBypassEnabled =
      this.isDevelopmentMode ||
      configService.get<string>('OTP_DEV_BYPASS')?.toLowerCase() === 'true';
    this.allowedOtpPhones = new Set(
      (configService.get<string>('OTP_DEV_ALLOWED_PHONES') ?? '')
        .split(',')
        .map((phone) => phone.trim())
        .filter(Boolean),
    );
  }

  async requestOtp(
    request: RequestOtpDto,
  ): Promise<{ success: true; message: string }> {
    this.assertOtpDeliveryAvailable(request.phone);
    if (request.role === AuthRole.Admin) {
      const admin = await this.database.query<AdminUserRow>(
        `SELECT id FROM public.users
         WHERE phone = $1 AND role = 'admin' AND is_active = TRUE`,
        [request.phone],
      );
      if (!admin.rows[0]) {
        throw new UnauthorizedException('Admin account is not provisioned.');
      }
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

  async verifyOtp(request: VerifyOtpDto): Promise<{
    access_token: string;
    user: UserProfile;
  }> {
    this.assertOtpDeliveryAvailable(request.phone);

    const challenge = this.usesStatelessOtpBypass()
      ? {
          code: DEVELOPMENT_OTP,
          role: request.role,
          expiresAt: Date.now() + OTP_TTL_MS,
        }
      : this.otpChallenges.get(request.phone);
    if (
      !challenge ||
      challenge.expiresAt < Date.now() ||
      challenge.role !== request.role ||
      challenge.code !== request.otp
    ) {
      throw new UnauthorizedException('Invalid or expired OTP.');
    }

    const user = await this.database.transaction(async (client) => {
      const result = await client.query<UserProfile>(
        `INSERT INTO public.users (phone, role, full_name)
         VALUES ($1, $2, $3)
         ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone
         RETURNING id, phone, email, full_name, role, preferred_lang, is_active, created_at`,
        [request.phone, request.role, request.full_name.trim()],
      );
      const profile = result.rows[0];
      if (!profile) {
        throw new Error('User upsert returned no profile.');
      }
      if (profile.role !== request.role) {
        throw new ConflictException(
          'This phone number is registered with a different role.',
        );
      }
      if (!profile.is_active) {
        throw new ForbiddenException('This account is inactive.');
      }

      if (request.role === AuthRole.Provider) {
        await client.query(
          `INSERT INTO public.provider_profiles (user_id)
           VALUES ($1)
           ON CONFLICT (user_id) DO NOTHING`,
          [profile.id],
        );
      }

      return profile;
    });

    this.otpChallenges.delete(request.phone);
    const payload: AuthTokenPayload = {
      sub: user.id,
      phone: user.phone,
      role: user.role,
    };

    return {
      access_token: await this.jwtService.signAsync(payload),
      user,
    };
  }

  async getProfile(userId: string): Promise<UserProfile> {
    const result = await this.database.query<UserProfile>(
      `SELECT id, phone, email, full_name, role, preferred_lang, is_active, created_at
       FROM public.users WHERE id = $1`,
      [userId],
    );
    const profile = result.rows[0];
    if (!profile) {
      throw new NotFoundException('User profile not found.');
    }
    return profile;
  }

  private usesStatelessOtpBypass(): boolean {
    return this.isProductionMode && this.isOtpBypassEnabled;
  }

  private assertOtpDeliveryAvailable(phone: string): void {
    if (!this.isOtpBypassEnabled) {
      throw new ServiceUnavailableException(
        'OTP delivery is not configured for this environment.',
      );
    }
    if (this.usesStatelessOtpBypass() && !this.allowedOtpPhones.has(phone)) {
      throw new ForbiddenException(
        'Development OTP bypass is limited to configured test phone numbers.',
      );
    }
  }
}
