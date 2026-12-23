import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { NotificationsService } from '../notifications/notifications.service.js';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from '../auth/auth.types.js';
import { ProviderOnboardingDto } from './dto/provider-onboarding.dto.js';
import { ProvidersService } from './providers.service.js';

describe('ProvidersService', () => {
  const provider = {
    id: 'provider-id',
    phone: null,
    role: AuthRole.Provider,
  };
  const onboarding = {
    full_name: 'Alyani Provider',
    phone: '+923001234567',
    category_ids: [17],
    city: 'Lahore',
    cnic_number: '3520212345671',
  };

  it('saves provider onboarding and creates a pending KYC approval', async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ onboarding_complete: false, is_verified: false }],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 17 }], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: provider.id }] })
        .mockResolvedValueOnce({
          rows: [
            {
              onboarding_complete: true,
              is_verified: false,
              is_locked: false,
              city: onboarding.city,
              lat: null,
              lng: null,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'kyc-id',
              cnic_number: onboarding.cnic_number,
              status: 'pending',
            },
          ],
        }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const notifications = { notifyAdmins: vi.fn().mockResolvedValue(undefined) };
    const service = new ProvidersService(
      database as never as DatabaseService,
      notifications as never as NotificationsService,
    );

    await expect(
      service.completeOnboarding(provider, onboarding),
    ).resolves.toMatchObject({
      onboarding_complete: true,
      is_verified: false,
      kyc: { id: 'kyc-id', status: 'pending' },
    });
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('SET city = $2, cnic_number = $3'),
      [provider.id, onboarding.city, onboarding.cnic_number, []],
    );
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('doc_or_issue_type'),
      [provider.id, onboarding.cnic_number],
    );
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('SELECT $1, unnest($2::int[])'),
      [provider.id, onboarding.category_ids],
    );
    expect(notifications.notifyAdmins).toHaveBeenCalledOnce();
  });

  it('rejects duplicate or more than two onboarding skills before database access', async () => {
    const database = { transaction: vi.fn() };
    const service = new ProvidersService(
      database as never as DatabaseService,
      { notifyAdmins: vi.fn() } as never as NotificationsService,
    );

    await expect(
      service.completeOnboarding(provider, {
        ...onboarding,
        category_ids: [17, 17],
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.completeOnboarding(provider, {
        ...onboarding,
        category_ids: [17, 18, 19],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(database.transaction).not.toHaveBeenCalled();
  });

  it('rejects provider skill changes after KYC submission', async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ is_locked: false, is_verified: false, skills_locked: true }],
        })
        .mockResolvedValueOnce({ rows: [{ id: 17 }] }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const service = new ProvidersService(
      database as never as DatabaseService,
      { notifyAdmins: vi.fn() } as never as NotificationsService,
    );

    await expect(
      service.updateStatus(provider, {
        category_ids: [18],
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(client.query).toHaveBeenCalledTimes(2);
  });

  it('rejects onboarding for a category that does not exist', async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ onboarding_complete: false, is_verified: false }],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }),
    };
    const database = {
      transaction: (work: (client: never) => Promise<unknown>) =>
        work(client as never),
    };
    const service = new ProvidersService(
      database as never as DatabaseService,
      { notifyAdmins: vi.fn() } as never as NotificationsService,
    );

    await expect(
      service.completeOnboarding(provider, onboarding),
    ).rejects.toThrow(BadRequestException);
    expect(client.query).toHaveBeenCalledTimes(3);
  });

  it('rejects names and cities that become too short after trimming', async () => {
    const database = {
      transaction: vi.fn(),
    };
    const service = new ProvidersService(
      database as never as DatabaseService,
      { notifyAdmins: vi.fn() } as never as NotificationsService,
    );

    await expect(
      service.completeOnboarding(provider, {
        ...onboarding,
        full_name: '  ',
        city: '  ',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(database.transaction).not.toHaveBeenCalled();
  });

  it('discovers verified providers by GPS radius and exposes weighted rating without phone/address', async () => {
    const database = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            user_id: 'prov-1',
            full_name: 'Ustad Tariq',
            is_verified: true,
            is_online: true,
            city: 'Dera Ghazi Khan',
            rating_avg: '4.85',
            average_rating: '4.85',
            total_reviews: 32,
            rating_distribution: { '1': 0, '2': 0, '3': 1, '4': 3, '5': 28 },
            total_jobs: 12,
            completed_jobs_count: 14,
            distance_km: 3.4,
          },
          {
            user_id: 'prov-2',
            full_name: 'Bilal Electric',
            is_verified: true,
            is_online: false,
            city: 'Dera Ghazi Khan',
            rating_avg: '5.00',
            average_rating: '0.00',
            total_reviews: 0,
            rating_distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
            total_jobs: 2,
            completed_jobs_count: 2,
            distance_km: 6.1,
          },
        ],
      }),
    };
    const service = new ProvidersService(
      database as never as DatabaseService,
      { notifyAdmins: vi.fn() } as never as NotificationsService,
    );

    const results = await service.findNearby({
      lat: 30.0489,
      lng: 70.6455,
      city: 'Dera Ghazi Khan',
      category_id: 1,
      radius_km: 10,
    });

    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      user_id: 'prov-1',
      full_name: 'Ustad Tariq',
      is_verified: true,
      is_online: true,
      city: 'Dera Ghazi Khan',
      rating_avg: 4.85,
      average_rating: 4.85,
      total_reviews: 32,
      rating_distribution: { '1': 0, '2': 0, '3': 1, '4': 3, '5': 28 },
      total_jobs: 14,
      completed_jobs_count: 14,
      portfolio_photo_urls: [],
      distance_km: 3.4,
    });
    // Zero-review providers must never receive a fabricated 5.0 rating
    expect(results[1]?.average_rating).toBe(0);
    expect(results[1]?.rating_avg).toBe(0);
    expect(results[1]?.total_reviews).toBe(0);
    expect(results[0]).not.toHaveProperty('phone');
    expect(results[1]?.is_online).toBe(false);
    expect(database.query.mock.calls[0]?.[0]).toContain('discovery_score');
  });

  it('falls back to city discovery for verified providers when GPS coordinates are unavailable', async () => {
    const database = {
      query: vi.fn().mockResolvedValueOnce({
        rows: [
          {
            user_id: 'prov-jampur',
            full_name: 'Jampur Solar Tech',
            is_verified: true,
            is_online: true,
            city: 'Jampur',
            rating_avg: '4.90',
            average_rating: '4.90',
            total_reviews: 10,
            rating_distribution: { '1': 0, '2': 0, '3': 0, '4': 1, '5': 9 },
            total_jobs: 5,
            completed_jobs_count: 5,
            distance_km: null,
          },
        ],
      }),
    };
    const service = new ProvidersService(
      database as never as DatabaseService,
      { notifyAdmins: vi.fn() } as never as NotificationsService,
    );

    const results = await service.findNearby({
      city: 'Jampur',
      category_id: 6,
    });

    expect(results).toEqual([
      {
        user_id: 'prov-jampur',
        full_name: 'Jampur Solar Tech',
        is_verified: true,
        is_online: true,
        city: 'Jampur',
        rating_avg: 4.9,
        average_rating: 4.9,
        total_reviews: 10,
        rating_distribution: { '1': 0, '2': 0, '3': 0, '4': 1, '5': 9 },
        total_jobs: 5,
        completed_jobs_count: 5,
        portfolio_photo_urls: [],
        distance_km: null,
      },
    ]);
  });

  it('normalizes 03XXXXXXXXX mobile numbers and validates up to 3 showcase JPEG photos', async () => {
    const jpegDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const localDto = plainToInstance(ProviderOnboardingDto, {
      ...onboarding,
      phone: '03001234567',
      portfolio_photo_urls: [jpegDataUrl, jpegDataUrl, jpegDataUrl],
    });
    expect(await validate(localDto)).toHaveLength(0);

    const intlDto = plainToInstance(ProviderOnboardingDto, {
      ...onboarding,
      phone: '+923001234567',
    });
    expect(await validate(intlDto)).toHaveLength(0);

    const invalidPhoneDto = plainToInstance(ProviderOnboardingDto, {
      ...onboarding,
      phone: '02112345678',
    });
    expect((await validate(invalidPhoneDto)).length).toBeGreaterThan(0);

    const tooManyPhotosDto = plainToInstance(ProviderOnboardingDto, {
      ...onboarding,
      phone: '03001234567',
      portfolio_photo_urls: [jpegDataUrl, jpegDataUrl, jpegDataUrl, jpegDataUrl],
    });
    expect((await validate(tooManyPhotosDto)).length).toBeGreaterThan(0);

    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [{ onboarding_complete: false, is_verified: false }],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 17 }], rowCount: 1 })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: provider.id }] })
        .mockResolvedValueOnce({
          rows: [
            {
              onboarding_complete: true,
              is_verified: false,
              is_locked: false,
              city: onboarding.city,
              lat: null,
              lng: null,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'kyc-id',
              cnic_number: onboarding.cnic_number,
              status: 'pending',
            },
          ],
        }),
    };
    const service = new ProvidersService(
      {
        transaction: (work: (c: never) => Promise<unknown>) =>
          work(client as never),
      } as never as DatabaseService,
      { notifyAdmins: vi.fn().mockResolvedValue(undefined) } as never as NotificationsService,
    );

    await service.completeOnboarding(provider, {
      ...onboarding,
      phone: '03001234567',
      portfolio_photo_urls: [jpegDataUrl],
    });
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('SET phone = $2, full_name = $3'),
      [provider.id, '+923001234567', onboarding.full_name],
    );
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('portfolio_photo_urls = $4'),
      [provider.id, onboarding.city, onboarding.cnic_number, [jpegDataUrl]],
    );
  });
});
