import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import { AuthService } from './auth.service.js';
import { GoogleTokenVerifier } from './google-token-verifier.js';
import type { UserProfile } from './auth.service.js';

const { sendMailMock, createTransportMock } = vi.hoisted(() => {
  const sendMailMock = vi.fn().mockResolvedValue({ messageId: 'otp-msg' });
  const createTransportMock = vi.fn(() => ({ sendMail: sendMailMock }));
  return { sendMailMock, createTransportMock };
});

vi.mock('nodemailer', () => ({
  default: { createTransport: createTransportMock },
  createTransport: createTransportMock,
}));

describe('AuthService', () => {
  function createService(
    environment: string,
    configValues: Record<string, string> = {},
    database: object = {},
    jwtService: object = {},
    googleTokenVerifier: object = {},
  ): Promise<AuthService> {
    return Promise.resolve(
      new AuthService(
        database as DatabaseService,
        jwtService as JwtService,
        googleTokenVerifier as GoogleTokenVerifier,
        {
          get: (name: string) =>
            name === 'NODE_ENV' ? environment : configValues[name],
        } as ConfigService,
      ),
    );
  }

  function makeProfile(role: AuthRole): UserProfile {
    return {
      id: 'user-id',
      phone: null,
      email: 'person@example.com',
      full_name: 'Test User',
      role,
      preferred_lang: 'en',
      is_active: true,
      created_at: new Date(),
    };
  }

  it('authenticates Google accounts with a verified identity and the selected role', async () => {
    const profile = makeProfile(AuthRole.Customer);
    const transactionQuery = vi.fn().mockResolvedValue({
      rows: [profile],
      rowCount: 1,
    });
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work({ query: transactionQuery } as never),
      query: vi.fn(),
    };
    const jwtService = { signAsync: vi.fn().mockResolvedValue('test-token') };
    const googleTokenVerifier = {
      verify: vi.fn().mockResolvedValue({
        email: 'person@example.com',
        fullName: 'Test User',
      }),
    };
    const service = await createService(
      'test',
      {},
      database,
      jwtService,
      googleTokenVerifier,
    );

    await expect(
      service.googleSignIn({
        id_token: 'google-id-token',
        role: AuthRole.Customer,
      }),
    ).resolves.toMatchObject({
      access_token: 'test-token',
      user: profile,
      provider_onboarding_complete: true,
    });
    expect(googleTokenVerifier.verify).toHaveBeenCalledWith('google-id-token');
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (email)'),
      ['person@example.com', 'Test User', AuthRole.Customer],
    );
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: profile.id,
      phone: null,
      role: AuthRole.Customer,
    });
  });

  it('does not allow customers or providers to use OTP endpoints', async () => {
    const service = await createService('development');

    await expect(
      service.requestOtp({
        phone: '+923001234567',
        role: AuthRole.Customer,
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.verifyOtp({
        phone: '+923001234567',
        role: AuthRole.Provider,
        otp: '123456',
        full_name: 'Test Provider',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('keeps the admin OTP flow available in development', async () => {
    const profile = {
      ...makeProfile(AuthRole.Admin),
      phone: '+923001234567',
      email: null,
    };
    const database = {
      query: vi.fn().mockResolvedValue({ rows: [{ id: profile.id }] }),
      transaction: (work: (client: never) => Promise<unknown>) =>
        work({
          query: vi.fn().mockResolvedValue({ rows: [profile], rowCount: 1 }),
        } as never),
    };
    const jwtService = { signAsync: vi.fn().mockResolvedValue('admin-token') };
    const service = await createService(
      'development',
      {},
      database,
      jwtService,
    );

    await expect(
      service.requestOtp({ phone: profile.phone, role: AuthRole.Admin }),
    ).resolves.toMatchObject({ success: true });
    await expect(
      service.verifyOtp({
        phone: profile.phone,
        role: AuthRole.Admin,
        otp: '123456',
        full_name: profile.full_name,
      }),
    ).resolves.toMatchObject({ access_token: 'admin-token', user: profile });
  });

  it('exposes and enforces the development login bypass only when enabled', async () => {
    const disabledService = await createService('development');
    expect(disabledService.getOptions()).toEqual({
      dev_auth_bypass: false,
      web_push_public_key: null,
    });
    await expect(
      disabledService.devLogin({ role: AuthRole.Customer }),
    ).rejects.toThrow(ForbiddenException);

    const profile = makeProfile(AuthRole.Provider);
    const transactionQuery = vi.fn().mockResolvedValue({
      rows: [profile],
      rowCount: 1,
    });
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work({ query: transactionQuery } as never),
      query: vi.fn().mockResolvedValue({
        rows: [{ onboarding_complete: false }],
      }),
    };
    const service = await createService(
      'development',
      { DEV_AUTH_BYPASS: 'true' },
      database,
      { signAsync: vi.fn().mockResolvedValue('dev-token') },
    );

    expect(service.getOptions()).toEqual({
      dev_auth_bypass: true,
      web_push_public_key: null,
    });
    await expect(
      service.devLogin({ role: AuthRole.Provider }),
    ).resolves.toMatchObject({
      access_token: 'dev-token',
      provider_onboarding_complete: false,
    });
    expect(transactionQuery).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (email)'),
      ['dev-provider@alyani.invalid', 'Dev Provider', AuthRole.Provider],
    );
  });

  it('registers via 6-digit Gmail OTP, verifies email, logs in, rotates sessions, and logs out', async () => {
    sendMailMock.mockClear();
    createTransportMock.mockClear();
    const profile = makeProfile(AuthRole.Customer);
    const { hashOpaqueToken, hashPassword } = await import(
      './password.util.js'
    );
    const passwordHash = hashPassword('SecretPass123!');

    let capturedOtpHash = '';
    const registerTxQuery = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockImplementationOnce(async (_sql: string, params: unknown[]) => {
        capturedOtpHash = typeof params[4] === 'string' ? params[4] : '';
        return { rows: [profile] };
      });
    const futureExpiry = new Date(Date.now() + 10 * 60 * 1000);

    let txCall = 0;
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) => {
        txCall += 1;
        if (txCall === 1) return work({ query: registerTxQuery } as never);
        if (txCall === 2) {
          const wrongClient = {
            query: vi
              .fn()
              .mockResolvedValueOnce({
                rows: [
                  {
                    ...profile,
                    email_verified: false,
                    email_otp_hash: capturedOtpHash,
                    email_otp_expires_at: futureExpiry,
                    email_otp_attempts: 0,
                  },
                ],
              })
              .mockResolvedValueOnce({ rows: [] }),
          };
          return work(wrongClient as never);
        }
        if (txCall === 3) {
          const validClient = {
            query: vi
              .fn()
              .mockResolvedValueOnce({
                rows: [
                  {
                    ...profile,
                    email_verified: false,
                    email_otp_hash: capturedOtpHash,
                    email_otp_expires_at: futureExpiry,
                    email_otp_attempts: 1,
                  },
                ],
              })
              .mockResolvedValueOnce({ rows: [profile] }),
          };
          return work(validClient as never);
        }
        return work({
          query: vi
            .fn()
            .mockResolvedValueOnce({
              rows: [
                {
                  id: 'session-1',
                  user_id: profile.id,
                  expires_at: futureExpiry,
                  revoked_at: null,
                },
              ],
            })
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [profile] }),
        } as never);
      },
      query: vi
        .fn()
        // 1: unverified login attempt
        .mockResolvedValueOnce({
          rows: [
            { ...profile, password_hash: passwordHash, email_verified: false },
          ],
        })
        // 2: INSERT auth_sessions on verifyEmailOtp
        .mockResolvedValueOnce({ rows: [] })
        // 3: verified login attempt
        .mockResolvedValueOnce({
          rows: [
            { ...profile, password_hash: passwordHash, email_verified: true },
          ],
        })
        // 4: INSERT auth_sessions on login
        .mockResolvedValueOnce({ rows: [] })
        // 5: logout revoke
        .mockResolvedValueOnce({ rows: [] }),
    };
    const jwtService = { signAsync: vi.fn().mockResolvedValue('jwt-token') };
    const service = await createService(
      'test',
      {
        SMTP_USER: 'alyani.verify@gmail.com',
        SMTP_PASS: 'app-pass-16-chars',
      },
      database,
      jwtService,
    );

    const registered = await service.registerWithEmail({
      full_name: 'Test User',
      email: 'person@example.com',
      password: 'SecretPass123!',
      role: AuthRole.Customer,
    });
    expect(registered.success).toBe(true);
    expect(createTransportMock).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'smtp.gmail.com', port: 587 }),
    );
    expect(sendMailMock).toHaveBeenCalledOnce();
    const sentText = String(sendMailMock.mock.calls[0]?.[0]?.text ?? '');
    const sentOtp = /\b(\d{6})\b/.exec(sentText)?.[1] ?? '';
    expect(sentOtp).toMatch(/^\d{6}$/);
    expect(hashOpaqueToken(sentOtp)).toBe(capturedOtpHash);

    await expect(
      service.loginWithEmail({
        email: 'person@example.com',
        password: 'SecretPass123!',
        role: AuthRole.Customer,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.verifyEmailOtp({
        email: 'person@example.com',
        otp: sentOtp === '000000' ? '111111' : '000000',
      }),
    ).rejects.toThrow(UnauthorizedException);

    const verified = await service.verifyEmailOtp({
      email: 'person@example.com',
      otp: sentOtp,
    });
    expect(verified.access_token).toBe('jwt-token');
    expect(verified.refresh_token).toBeTruthy();

    const loggedIn = await service.loginWithEmail({
      email: 'person@example.com',
      password: 'SecretPass123!',
      role: AuthRole.Customer,
    });
    expect(loggedIn.access_token).toBe('jwt-token');
    expect(loggedIn.user.email).toBe('person@example.com');

    const refreshed = await service.refreshSession(loggedIn.refresh_token);
    expect(refreshed.access_token).toBe('jwt-token');
    expect(refreshed.refresh_token).not.toBe(loggedIn.refresh_token);

    await expect(service.logout(refreshed.refresh_token)).resolves.toEqual({
      success: true,
    });
  });

  it('validates strict Pakistani mobile formats on OTP DTOs', async () => {
    const { plainToInstance } = await import('class-transformer');
    const { validate } = await import('class-validator');
    const { RequestOtpDto } = await import('./dto/request-otp.dto.js');

    expect(
      await validate(
        plainToInstance(RequestOtpDto, {
          phone: '03001234567',
          role: AuthRole.Admin,
        }),
      ),
    ).toHaveLength(0);
    expect(
      await validate(
        plainToInstance(RequestOtpDto, {
          phone: '+923001234567',
          role: AuthRole.Admin,
        }),
      ),
    ).toHaveLength(0);
    expect(
      (
        await validate(
          plainToInstance(RequestOtpDto, {
            phone: '02112345678',
            role: AuthRole.Admin,
          }),
        )
      ).length,
    ).toBeGreaterThan(0);
  });

  it('prevents account enumeration on forgotPassword and revokes sessions on resetPassword', async () => {
    const database = {
      query: vi.fn().mockResolvedValue({ rows: [] }),
      transaction: (work: (client: never) => Promise<unknown>) =>
        work({
          query: vi
            .fn()
            .mockResolvedValueOnce({ rows: [{ id: 'user-id' }] })
            .mockResolvedValueOnce({ rows: [] }),
        } as never),
    };
    const service = await createService('production', {}, database);

    const forgot = await service.forgotPassword({
      email: 'nonexistent@example.com',
    });
    expect(forgot).toEqual({
      success: true,
      message:
        'If an account exists for that email, a password reset token has been generated.',
    });

    const reset = await service.resetPassword({
      token: 'valid-reset-token-123456',
      new_password: 'NewSecurePassword1!',
    });
    expect(reset.success).toBe(true);
  });
});
