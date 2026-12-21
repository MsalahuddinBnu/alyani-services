import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  async function createService(
    environment: string,
    configValues: Record<string, string> = {},
    database: object = {},
    jwtService: object = {},
  ): Promise<AuthService> {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DatabaseService, useValue: database },
        { provide: JwtService, useValue: jwtService },
        {
          provide: ConfigService,
          useValue: {
            get: (name: string) =>
              name === 'NODE_ENV' ? environment : configValues[name],
          },
        },
      ],
    }).compile();

    return moduleRef.get(AuthService);
  }

  it('uses the fixed test OTP in development', async () => {
    const service = await createService('development');

    await expect(
      service.requestOtp({
        phone: '+923001234567',
        role: AuthRole.Customer,
      }),
    ).resolves.toEqual({
      success: true,
      message: 'OTP sent (use 123456 in dev)',
    });
  }, 20_000);

  it('does not claim to send OTPs in production without a delivery provider', async () => {
    const service = await createService('production');

    await expect(
      service.requestOtp({
        phone: '+923001234567',
        role: AuthRole.Customer,
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  }, 20_000);

  it('uses a stateless OTP for allowlisted production test phones', async () => {
    const phone = '+923001234567';
    const profile = {
      id: 'user-id',
      phone,
      email: null,
      full_name: 'Test User',
      role: AuthRole.Customer,
      preferred_lang: 'en',
      is_active: true,
      created_at: new Date(),
    };
    const query = vi.fn().mockResolvedValue({ rows: [profile] });
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work({ query } as never),
    };
    const jwtService = { signAsync: vi.fn().mockResolvedValue('test-token') };
    const service = await createService(
      'production',
      {
        OTP_DEV_BYPASS: 'true',
        OTP_DEV_ALLOWED_PHONES: phone,
      },
      database,
      jwtService,
    );

    await expect(
      service.requestOtp({ phone, role: AuthRole.Customer }),
    ).resolves.toEqual({
      success: true,
      message: 'OTP sent (use 123456 for allowlisted test phones)',
    });
    await expect(
      service.verifyOtp({
        phone,
        role: AuthRole.Customer,
        otp: '123456',
        full_name: 'Test User',
      }),
    ).resolves.toMatchObject({ access_token: 'test-token', user: profile });
  });

  it('rejects production OTP bypass requests outside the phone allowlist', async () => {
    const service = await createService('production', {
      OTP_DEV_BYPASS: 'true',
      OTP_DEV_ALLOWED_PHONES: '+923009999999',
    });

    await expect(
      service.requestOtp({
        phone: '+923001234567',
        role: AuthRole.Customer,
      }),
    ).rejects.toThrow('limited to configured test phone numbers');
  });

  it('loads the authenticated user profile', async () => {
    const profile = {
      id: 'user-id',
      phone: '+923001234567',
      email: null,
      full_name: 'Test User',
      role: AuthRole.Customer,
      preferred_lang: 'en',
      is_active: true,
      created_at: new Date(),
    };
    const database = {
      query: vi.fn().mockResolvedValue({ rows: [profile] }),
    };
    const service = await createService('test', {}, database);

    await expect(service.getProfile(profile.id)).resolves.toEqual(profile);
  });
});
