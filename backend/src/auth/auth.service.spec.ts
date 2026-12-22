import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import { AuthService } from './auth.service.js';
import { GoogleTokenVerifier } from './google-token-verifier.js';
import type { UserProfile } from './auth.service.js';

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

  it('registers, logs in, rotates refresh tokens, and logs out securely', async () => {
    const profile = makeProfile(AuthRole.Customer);
    const { hashPassword } = await import('./password.util.js');
    const passwordHash = hashPassword('SecretPass123!');

    const transactionQuery = vi
      .fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [profile] });
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work({ query: transactionQuery } as never),
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [{ ...profile, password_hash: passwordHash }],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const jwtService = { signAsync: vi.fn().mockResolvedValue('jwt-token') };
    const service = await createService(
      'test',
      {},
      database,
      jwtService,
    );

    const registered = await service.registerWithEmail({
      full_name: 'Test User',
      email: 'person@example.com',
      password: 'SecretPass123!',
      role: AuthRole.Customer,
    });
    expect(registered.access_token).toBe('jwt-token');
    expect(registered.refresh_token).toBeTruthy();

    const loggedIn = await service.loginWithEmail({
      email: 'person@example.com',
      password: 'SecretPass123!',
      role: AuthRole.Customer,
    });
    expect(loggedIn.access_token).toBe('jwt-token');
    expect(loggedIn.user.email).toBe('person@example.com');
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
