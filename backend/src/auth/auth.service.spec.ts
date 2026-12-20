import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from './auth.types.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  async function createService(environment: string): Promise<AuthService> {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DatabaseService, useValue: {} },
        { provide: JwtService, useValue: {} },
        {
          provide: ConfigService,
          useValue: {
            get: (name: string) =>
              name === 'NODE_ENV' ? environment : undefined,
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
});
