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
import { randomInt, timingSafeEqual } from 'node:crypto';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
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
const EMAIL_OTP_TTL_MINUTES = 10;
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com',
  'guerrillamail.com',
  'mailinator.com',
  'tempmail.com',
  'yopmail.com',
]);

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
  email_verified: boolean;
}

interface EmailOtpUserRow extends UserProfile {
  email_verified: boolean;
  email_otp_hash: string | null;
  email_otp_expires_at: Date | null;
  email_otp_attempts: number;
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
  private readonly smtpHost: string | null;
  private readonly smtpPort: number;
  private readonly smtpUser: string | null;
  private readonly smtpPass: string | null;
  private readonly smtpFrom: string | null;
  private readonly smtpSecure: boolean;
  private emailTransport: Transporter | null = null;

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
        .map((phone) => this.normalizePakistanPhone(phone))
        .filter(Boolean),
    );
    this.vapidPublicKey =
      configService.get<string>('VAPID_PUBLIC_KEY')?.trim() || null;
    this.smtpUser = configService.get<string>('SMTP_USER')?.trim() || null;
    this.smtpPass = configService.get<string>('SMTP_PASS')?.trim() || null;
    this.smtpHost =
      configService.get<string>('SMTP_HOST')?.trim() ||
      (this.smtpUser && this.smtpPass ? 'smtp.gmail.com' : null);
    const rawSmtpPort = configService.get<string>('SMTP_PORT')?.trim();
    this.smtpPort = rawSmtpPort ? Number(rawSmtpPort) : 587;
    this.smtpFrom =
      configService.get<string>('SMTP_FROM')?.trim() || this.smtpUser;
    this.smtpSecure =
      configService.get<string>('SMTP_SECURE')?.toLowerCase() === 'true' ||
      this.smtpPort === 465;
  }

  getOptions() {
    return {
      dev_auth_bypass: this.isDevAuthBypassEnabled,
      web_push_public_key: this.vapidPublicKey,
    };
  }

  async registerWithEmail(
    request: EmailRegisterDto,
    clientIp?: string,
  ): Promise<{ success: true; message: string }> {
    const email = request.email.trim().toLowerCase();
    this.assertEmailAllowed(email);
    const fullName = request.full_name.trim();
    if (fullName.length < 2) {
      throw new BadRequestException(
        'Full name must contain at least 2 characters.',
      );
    }
    this.assertNotRateLimited(`register:${clientIp ?? 'unknown'}:${email}`);
    this.getEmailTransport();

    const passwordHash = hashPassword(request.password);
    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const otpHash = hashOpaqueToken(otp);

    await this.database.transaction(async (client) => {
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
           email_otp_hash, email_otp_expires_at, email_otp_attempts
         )
         VALUES (
           $1, $2, $3, $4, FALSE, $5,
           NOW() + ($6 || ' minutes')::interval, 0
         )
         RETURNING id, phone, email, full_name, role, preferred_lang,
                   is_active, created_at`,
        [
          email,
          fullName,
          request.role,
          passwordHash,
          otpHash,
          String(EMAIL_OTP_TTL_MINUTES),
        ],
      );
      const profile = inserted.rows[0];
      if (!profile) {
        throw new Error('User registration returned no profile.');
      }
      await this.ensureProviderProfile(client, profile);
    });

    await this.sendEmailOtp(email, otp);
    return {
      success: true,
      message: 'A six-digit verification code was sent to your email address.',
    };
  }

  async loginWithEmail(
    request: EmailLoginDto,
    userAgent?: string,
    clientIp?: string,
  ): Promise<AuthResponse> {
    const email = request.email.trim().toLowerCase();
    this.assertEmailAllowed(email);
    const rateKey = `login:${clientIp ?? 'unknown'}:${email}`;
    this.assertNotRateLimited(rateKey);

    const result = await this.database.query<AuthUserWithPasswordRow>(
      `SELECT id, phone, email, full_name, role, preferred_lang, is_active,
              created_at, password_hash, email_verified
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
    if (!user.email_verified) {
      throw new ForbiddenException('Verify your email address before signing in.');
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

  async requestEmailOtp(
    request: { email: string },
    clientIp?: string,
  ): Promise<{ success: true; message: string }> {
    const email = request.email.trim().toLowerCase();
    this.assertEmailAllowed(email);
    const rateKey = `email-otp:${clientIp ?? 'unknown'}:${email}`;
    this.assertNotRateLimited(rateKey);
    this.recordRateLimitAttempt(rateKey);

    const otp = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const result = await this.database.query<{ email: string }>(
      `UPDATE public.users
       SET email_otp_hash = $2,
           email_otp_expires_at = NOW() + ($3 || ' minutes')::interval,
           email_otp_attempts = 0
       WHERE LOWER(email) = $1 AND email_verified = FALSE
       RETURNING email`,
      [email, hashOpaqueToken(otp), String(EMAIL_OTP_TTL_MINUTES)],
    );
    if (result.rows[0]) {
      await this.sendEmailOtp(result.rows[0].email, otp);
    }
    return {
      success: true,
      message: 'If this address needs verification, a new code has been sent.',
    };
  }

  async verifyEmailOtp(
    request: { email: string; otp: string },
    userAgent?: string,
  ): Promise<AuthResponse> {
    const email = request.email.trim().toLowerCase();
    this.assertEmailAllowed(email);
    const profile = await this.database.transaction(async (client) => {
      const result = await client.query<EmailOtpUserRow>(
        `SELECT id, phone, email, full_name, role, preferred_lang, is_active,
                created_at, email_verified, email_otp_hash, email_otp_expires_at,
                email_otp_attempts
         FROM public.users
         WHERE LOWER(email) = $1
         FOR UPDATE`,
        [email],
      );
      const pendingUser = result.rows[0];
      if (
        !pendingUser ||
        pendingUser.email_verified ||
        pendingUser.email_otp_attempts >= 5 ||
        !pendingUser.email_otp_hash ||
        !pendingUser.email_otp_expires_at ||
        new Date(pendingUser.email_otp_expires_at).getTime() <= Date.now() ||
        !this.matchesOtpHash(request.otp, pendingUser.email_otp_hash)
      ) {
        if (pendingUser && pendingUser.email_otp_attempts < 5) {
          await client.query(
            `UPDATE public.users
             SET email_otp_attempts = email_otp_attempts + 1,
                 email_otp_hash = CASE
                   WHEN email_otp_attempts >= 4 THEN NULL
                   ELSE email_otp_hash
                 END
             WHERE id = $1`,
            [pendingUser.id],
          );
        }
        return null;
      }

      const verified = await client.query<UserProfile>(
        `UPDATE public.users
         SET email_verified = TRUE,
             email_otp_hash = NULL,
             email_otp_expires_at = NULL,
             email_otp_attempts = 0,
             email_verification_token_hash = NULL,
             email_verification_expires_at = NULL
         WHERE id = $1
         RETURNING id, phone, email, full_name, role, preferred_lang,
                   is_active, created_at`,
        [pendingUser.id],
      );
      return verified.rows[0] ?? null;
    });

    if (!profile) {
      throw new UnauthorizedException('Invalid or expired email verification code.');
    }
    if (!profile.is_active) {
      throw new ForbiddenException('This account is inactive.');
    }
    return this.createAuthResponse(profile, userAgent);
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
        `INSERT INTO public.users (email, full_name, role, email_verified)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (email) DO UPDATE
         SET email = EXCLUDED.email, email_verified = TRUE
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
        `INSERT INTO public.users (email, full_name, role, email_verified)
         VALUES ($1, $2, $3, TRUE)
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
    const phone = this.normalizePakistanPhone(request.phone);
    this.assertOtpDeliveryAvailable(phone);
    const admin = await this.database.query<AdminUserRow>(
      `SELECT id FROM public.users
       WHERE phone = $1 AND role = 'admin' AND is_active = TRUE`,
      [phone],
    );
    if (!admin.rows[0]) {
      throw new UnauthorizedException('Admin account is not provisioned.');
    }

    if (!this.usesStatelessOtpBypass()) {
      this.otpChallenges.set(phone, {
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
    const phone = this.normalizePakistanPhone(request.phone);
    this.assertOtpDeliveryAvailable(phone);

    const challenge = this.usesStatelessOtpBypass()
      ? {
          code: DEVELOPMENT_OTP,
          role: request.role,
          expiresAt: Date.now() + OTP_TTL_MS,
        }
      : this.otpChallenges.get(phone);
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
        [phone, request.role, request.full_name.trim()],
      );
      const profile = result.rows[0];
      if (!profile) {
        throw new Error('Admin user upsert returned no profile.');
      }
      this.assertRoleAndActive(profile, request.role);
      return profile;
    });

    this.otpChallenges.delete(phone);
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

  private assertEmailAllowed(email: string): void {
    const domain = email.split('@').at(-1)?.toLowerCase();
    if (!domain || DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
      throw new BadRequestException('Use a valid, non-disposable email address.');
    }
  }

  private getEmailTransport(): Transporter {
    if (this.emailTransport) return this.emailTransport;
    if (
      !this.smtpHost ||
      !this.smtpUser ||
      !this.smtpPass ||
      !this.smtpFrom ||
      !Number.isInteger(this.smtpPort) ||
      this.smtpPort < 1 ||
      this.smtpPort > 65535
    ) {
      throw new ServiceUnavailableException(
        'Email verification is unavailable because SMTP is not configured.',
      );
    }
    this.emailTransport = nodemailer.createTransport({
      host: this.smtpHost,
      port: this.smtpPort,
      secure: this.smtpSecure,
      auth: { user: this.smtpUser, pass: this.smtpPass },
    });
    return this.emailTransport;
  }

  private async sendEmailOtp(email: string, otp: string): Promise<void> {
    const transport = this.getEmailTransport();
    await transport.sendMail({
      from: this.smtpFrom ?? undefined,
      to: email,
      subject: 'Your ALYANI SERVICES verification code',
      text: `Your verification code is ${otp}. It expires in ${EMAIL_OTP_TTL_MINUTES} minutes.`,
      html: `<p>Your ALYANI SERVICES verification code is:</p><p style="font-size:24px;font-weight:700;letter-spacing:6px">${otp}</p><p>This code expires in ${EMAIL_OTP_TTL_MINUTES} minutes.</p>`,
    });
  }

  private matchesOtpHash(otp: string, expectedHash: string): boolean {
    const expected = Buffer.from(expectedHash, 'hex');
    const actual = Buffer.from(hashOpaqueToken(otp), 'hex');
    return (
      expected.length === actual.length &&
      expected.length > 0 &&
      timingSafeEqual(expected, actual)
    );
  }

  private normalizePakistanPhone(phone: string): string {
    return phone.startsWith('03') ? `+92${phone.slice(1)}` : phone;
  }
}
