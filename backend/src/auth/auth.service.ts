import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { PoolClient, QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import type { AuthTokenPayload } from './auth.types.js';
import type { DevLoginDto } from './dto/dev-login.dto.js';
import type { EmailLoginDto } from './dto/email-login.dto.js';
import type { EmailRegisterDto } from './dto/email-register.dto.js';
import type { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import type { GoogleSignInDto } from './dto/google-sign-in.dto.js';
import type { RequestOtpDto } from './dto/request-otp.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';
import type { VerifyOtpDto } from './dto/verify-otp.dto.js';
import { GoogleTokenVerifier } from './google-token-verifier.js';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from './password.util.js';

const OTP_TTL_MS = 5 * 60 * 1000;
const REFRESH_TOKEN_TTL_DAYS = 30;
const RESET_TOKEN_TTL_MINUTES = 30;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 8;
const DEVELOPMENT_OTP = '123456';

interface OtpChallenge {
  code: string;
  role: AuthRole;
  expiresAt: number;
}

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

interface AdminUserRow extends QueryResultRow {
  id: string;
}

export interface AuthResponse {
  access_token: string;
  refresh_token?: string;
  user: UserProfile;
  provider_onboarding_complete: boolean;
}

interface AuthUserWithPasswordRow extends UserProfile {
  password_hash: string | null;
}

interface AuthSessionRow extends QueryResultRow {
  id: string;
  user_id: string;
  expires_at: Date;
  revoked_at: Date | null;
}

interface RateLimitBucket {
  attempts: number;
  resetAt: number;
}

@Injectable()
export class AuthService {
  private readonly otpChallenges = new Map<string, OtpChallenge>();
  private readonly rateLimits = new Map<string, RateLimitBucket>();
  private readonly isDevelopmentMode: boolean;
  private readonly isProductionMode: boolean;
  private readonly isOtpBypassEnabled: boolean;
  private readonly isDevAuthBypassEnabled: boolean;
  private readonly allowedOtpPhones: Set<string>;
  private readonly vapidPublicKey: string | null;

  constructor(
    private readonly database: DatabaseService,
    private readonly jwtService: JwtService,
    private readonly googleTokenVerifier: GoogleTokenVerifier,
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
    this.isDevAuthBypassEnabled =
      !this.isProductionMode &&
      configService.get<string>('DEV_AUTH_BYPASS')?.toLowerCase() === 'true';
    this.allowedOtpPhones = new Set(
      (configService.get<string>('OTP_DEV_ALLOWED_PHONES') ?? '')
        .split(',')
        .map((phone) => phone.trim())
        .filter(Boolean),
    );
    this.vapidPublicKey =
      configService.get<string>('VAPID_PUBLIC_KEY')?.trim() || null;
  }

  getOptions() {
    return {
      dev_auth_bypass: this.isDevAuthBypassEnabled,
      web_push_public_key: this.vapidPublicKey,
    };
  }

  async registerWithEmail(
    request: EmailRegisterDto,
    userAgent?: string,
    clientIp?: string,
  ): Promise<AuthResponse> {
    const email = request.email.trim().toLowerCase();
    const fullName = request.full_name.trim();
    if (fullName.length < 2) {
      throw new BadRequestException(
        'Full name must contain at least 2 characters.',
      );
    }
    this.assertNotRateLimited(`register:${clientIp ?? 'unknown'}:${email}`);

    const passwordHash = hashPassword(request.password);
    const verificationToken = generateOpaqueToken(24);
    const verificationTokenHash = hashOpaqueToken(verificationToken);

    const user = await this.database.transaction(async (client) => {
      const existing = await client.query<AuthUserWithPasswordRow>(
        `SELECT id, phone, email, full_name, role, preferred_lang, is_active,
                created_at, password_hash
         FROM public.users
         WHERE LOWER(email) = $1
         FOR UPDATE`,
        [email],
      );
      if (existing.rows[0]) {
        throw new ConflictException(
          'An account with this email already exists. Please sign in.',
        );
      }

      const inserted = await client.query<UserProfile>(
        `INSERT INTO public.users (
           email, full_name, role, password_hash, email_verified,
           email_verification_token_hash, email_verification_expires_at
         )
         VALUES ($1, $2, $3, $4, FALSE, $5, NOW() + INTERVAL '24 hours')
         RETURNING id, phone, email, full_name, role, preferred_lang,
                   is_active, created_at`,
        [email, fullName, request.role, passwordHash, verificationTokenHash],
      );
      const profile = inserted.rows[0];
      if (!profile) {
        throw new Error('User registration returned no profile.');
      }
      await this.ensureProviderProfile(client, profile);
      return profile;
    });

    return this.createAuthResponse(user, userAgent);
  }

  async loginWithEmail(
    request: EmailLoginDto,
    userAgent?: string,
    clientIp?: string,
  ): Promise<AuthResponse> {
    const email = request.email.trim().toLowerCase();
    const rateKey = `login:${clientIp ?? 'unknown'}:${email}`;
    this.assertNotRateLimited(rateKey);

    const result = await this.database.query<AuthUserWithPasswordRow>(
      `SELECT id, phone, email, full_name, role, preferred_lang, is_active,
              created_at, password_hash
       FROM public.users
       WHERE LOWER(email) = $1`,
      [email],
    );
    const user = result.rows[0];
    if (
      !user ||
      !user.password_hash ||
      !verifyPassword(request.password, user.password_hash)
    ) {
      this.recordRateLimitAttempt(rateKey);
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (request.role && user.role !== request.role) {
      throw new ConflictException(
        `This account is registered as ${user.role}. Please switch roles to sign in.`,
      );
    }
    if (!user.is_active) {
      throw new ForbiddenException('This account is inactive.');
    }

    this.rateLimits.delete(rateKey);
    const safeProfile: UserProfile = {
      id: user.id,
      phone: user.phone,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      preferred_lang: user.preferred_lang,
      is_active: user.is_active,
      created_at: user.created_at,
    };
    return this.createAuthResponse(safeProfile, userAgent);
  }

  async forgotPassword(request: ForgotPasswordDto, clientIp?: string) {
    const email = request.email.trim().toLowerCase();
    const rateKey = `forgot:${clientIp ?? 'unknown'}:${email}`;
    this.assertNotRateLimited(rateKey);
    this.recordRateLimitAttempt(rateKey);

    const resetToken = generateOpaqueToken(32);
    const resetTokenHash = hashOpaqueToken(resetToken);

    const result = await this.database.query<{ id: string }>(
      `UPDATE public.users
       SET password_reset_token_hash = $2,
           password_reset_expires_at = NOW() + ($3 || ' minutes')::interval
       WHERE LOWER(email) = $1 AND is_active = TRUE
       RETURNING id`,
      [email, resetTokenHash, String(RESET_TOKEN_TTL_MINUTES)],
    );

    const response: {
      success: true;
      message: string;
      dev_reset_token?: string;
    } = {
      success: true,
      message:
        'If an account exists for that email, a password reset token has been generated.',
    };
    if (!this.isProductionMode && result.rows[0]) {
      response.dev_reset_token = resetToken;
    }
    return response;
  }

  async resetPassword(request: ResetPasswordDto) {
    const tokenHash = hashOpaqueToken(request.token.trim());
    const newPasswordHash = hashPassword(request.new_password);

    return this.database.transaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `UPDATE public.users
         SET password_hash = $2,
             password_reset_token_hash = NULL,
             password_reset_expires_at = NULL
         WHERE password_reset_token_hash = $1
           AND password_reset_expires_at > NOW()
           AND is_active = TRUE
         RETURNING id`,
        [tokenHash, newPasswordHash],
      );
      const user = result.rows[0];
      if (!user) {
        throw new BadRequestException(
          'Invalid or expired password reset token.',
        );
      }

      // Revoke all existing refresh sessions on password reset
      await client.query(
        `UPDATE public.auth_sessions
         SET revoked_at = NOW()
         WHERE user_id = $1 AND revoked_at IS NULL`,
        [user.id],
      );

      return {
        success: true,
        message: 'Your password has been updated. Please sign in.',
      };
    });
  }

  async verifyEmail(token: string) {
    const tokenHash = hashOpaqueToken(token.trim());
    const result = await this.database.query<{ id: string }>(
      `UPDATE public.users
       SET email_verified = TRUE,
           email_verification_token_hash = NULL,
           email_verification_expires_at = NULL
       WHERE email_verification_token_hash = $1
         AND email_verification_expires_at > NOW()
       RETURNING id`,
      [tokenHash],
    );
    if (!result.rows[0]) {
      throw new BadRequestException('Invalid or expired verification token.');
    }
    return { success: true };
  }

  async getSession(userId: string) {
    const user = await this.getProfile(userId);
    if (!user.is_active) {
      throw new ForbiddenException('This account is inactive.');
    }
    const providerOnboardingComplete =
      user.role !== AuthRole.Provider ||
      (await this.isProviderOnboardingComplete(user.id));
    return {
      user,
      provider_onboarding_complete: providerOnboardingComplete,
    };
  }

  async refreshSession(
    refreshToken: string | null | undefined,
    userAgent?: string,
  ): Promise<AuthResponse> {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is missing.');
    }
    const tokenHash = hashOpaqueToken(refreshToken);
    const nextRefreshToken = generateOpaqueToken(32);
    const nextRefreshHash = hashOpaqueToken(nextRefreshToken);

    const user = await this.database.transaction(async (client) => {
      const sessionResult = await client.query<AuthSessionRow>(
        `SELECT id, user_id, expires_at, revoked_at
         FROM public.auth_sessions
         WHERE refresh_token_hash = $1
         FOR UPDATE`,
        [tokenHash],
      );
      const session = sessionResult.rows[0];
      if (
        !session ||
        session.revoked_at !== null ||
        new Date(session.expires_at).getTime() <= Date.now()
      ) {
        throw new UnauthorizedException('Session expired or revoked.');
      }

      await client.query(
        `UPDATE public.auth_sessions
         SET refresh_token_hash = $2,
             user_agent = COALESCE($3, user_agent),
             expires_at = NOW() + ($4 || ' days')::interval,
             last_used_at = NOW()
         WHERE id = $1`,
        [
          session.id,
          nextRefreshHash,
          userAgent ?? null,
          String(REFRESH_TOKEN_TTL_DAYS),
        ],
      );

      const userResult = await client.query<UserProfile>(
        `SELECT id, phone, email, full_name, role, preferred_lang, is_active, created_at
         FROM public.users
         WHERE id = $1`,
        [session.user_id],
      );
      const profile = userResult.rows[0];
      if (!profile || !profile.is_active) {
        throw new UnauthorizedException('User account is unavailable.');
      }
      return profile;
    });

    const payload: AuthTokenPayload = {
      sub: user.id,
      phone: user.phone,
      role: user.role,
    };
    const providerOnboardingComplete =
      user.role !== AuthRole.Provider ||
      (await this.isProviderOnboardingComplete(user.id));

    return {
      access_token: await this.jwtService.signAsync(payload),
      refresh_token: nextRefreshToken,
      user,
      provider_onboarding_complete: providerOnboardingComplete,
    };
  }

  async logout(refreshToken?: string | null): Promise<{ success: true }> {
    if (refreshToken) {
      const tokenHash = hashOpaqueToken(refreshToken);
      await this.database.query(
        `UPDATE public.auth_sessions
         SET revoked_at = NOW()
         WHERE refresh_token_hash = $1 AND revoked_at IS NULL`,
        [tokenHash],
      );
    }
    return { success: true };
  }

  async googleSignIn(request: GoogleSignInDto): Promise<AuthResponse> {
    const identity = await this.googleTokenVerifier.verify(request.id_token);
    const user = await this.database.transaction(async (client) => {
      const result = await client.query<UserProfile>(
        `INSERT INTO public.users (email, full_name, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
         RETURNING id, phone, email, full_name, role, preferred_lang,
                   is_active, created_at`,
        [identity.email, identity.fullName, request.role],
      );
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

  async devLogin(request: DevLoginDto): Promise<AuthResponse> {
    if (!this.isDevAuthBypassEnabled) {
      throw new ForbiddenException(
        'Development authentication is not enabled.',
      );
    }
    const email = `dev-${request.role}@alyani.invalid`;
    const fullName =
      request.role === AuthRole.Provider ? 'Dev Provider' : 'Dev Customer';
    const user = await this.database.transaction(async (client) => {
      const result = await client.query<UserProfile>(
        `INSERT INTO public.users (email, full_name, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
         RETURNING id, phone, email, full_name, role, preferred_lang,
                   is_active, created_at`,
        [email, fullName, request.role],
      );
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

  async requestOtp(
    request: RequestOtpDto,
  ): Promise<{ success: true; message: string }> {
    this.assertAdminOtpRole(request.role);
    this.assertOtpDeliveryAvailable(request.phone);
    const admin = await this.database.query<AdminUserRow>(
      `SELECT id FROM public.users
       WHERE phone = $1 AND role = 'admin' AND is_active = TRUE`,
      [request.phone],
    );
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

  async verifyOtp(request: VerifyOtpDto): Promise<AuthResponse> {
    this.assertAdminOtpRole(request.role);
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
         RETURNING id, phone, email, full_name, role, preferred_lang,
                   is_active, created_at`,
        [request.phone, request.role, request.full_name.trim()],
      );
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

  private async createAuthResponse(
    user: UserProfile,
    userAgent?: string,
  ): Promise<AuthResponse> {
    const payload: AuthTokenPayload = {
      sub: user.id,
      phone: user.phone,
      role: user.role,
    };
    const providerOnboardingComplete =
      user.role !== AuthRole.Provider ||
      (await this.isProviderOnboardingComplete(user.id));
    const refreshToken = generateOpaqueToken(32);
    const refreshHash = hashOpaqueToken(refreshToken);

    await this.database.query(
      `INSERT INTO public.auth_sessions (
         user_id, refresh_token_hash, user_agent, expires_at
       )
       VALUES ($1, $2, $3, NOW() + ($4 || ' days')::interval)`,
      [user.id, refreshHash, userAgent ?? null, String(REFRESH_TOKEN_TTL_DAYS)],
    );

    return {
      access_token: await this.jwtService.signAsync(payload),
      refresh_token: refreshToken,
      user,
      provider_onboarding_complete: providerOnboardingComplete,
    };
  }

  private assertNotRateLimited(key: string): void {
    const bucket = this.rateLimits.get(key);
    if (!bucket) return;
    if (bucket.resetAt <= Date.now()) {
      this.rateLimits.delete(key);
      return;
    }
    if (bucket.attempts >= RATE_LIMIT_MAX_ATTEMPTS) {
      throw new HttpException(
        'Too many attempts. Please wait 15 minutes and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private recordRateLimitAttempt(key: string): void {
    const now = Date.now();
    const existing = this.rateLimits.get(key);
    if (!existing || existing.resetAt <= now) {
      this.rateLimits.set(key, {
        attempts: 1,
        resetAt: now + RATE_LIMIT_WINDOW_MS,
      });
      return;
    }
    existing.attempts += 1;
  }

  private async isProviderOnboardingComplete(userId: string): Promise<boolean> {
    const result = await this.database.query<{ onboarding_complete: boolean }>(
      `SELECT onboarding_complete
       FROM public.provider_profiles
       WHERE user_id = $1`,
      [userId],
    );
    return result.rows[0]?.onboarding_complete === true;
  }

  private async ensureProviderProfile(
    client: PoolClient,
    profile: UserProfile,
  ): Promise<void> {
    if (profile.role === AuthRole.Provider) {
      await client.query(
        `INSERT INTO public.provider_profiles (user_id)
         VALUES ($1)
         ON CONFLICT (user_id) DO NOTHING`,
        [profile.id],
      );
    }
  }

  private assertRoleAndActive(user: UserProfile, requestedRole: AuthRole): void {
    if (user.role !== requestedRole) {
      throw new ConflictException(
        'This Google account is registered with a different role.',
      );
    }
    if (!user.is_active) {
      throw new ForbiddenException('This account is inactive.');
    }
  }

  private assertAdminOtpRole(role: AuthRole): void {
    if (role !== AuthRole.Admin) {
      throw new BadRequestException(
        'Customer and provider accounts must use Google sign-in.',
      );
    }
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
