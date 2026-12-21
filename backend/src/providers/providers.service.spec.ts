import { BadRequestException } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service.js';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from '../auth/auth.types.js';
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
    category_id: 17,
    city: 'Lahore',
    cnic_number: '3520212345671',
  };

  it('saves provider onboarding and creates a pending KYC approval', async () => {
    const client = {
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ id: onboarding.category_id }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: provider.id }] })
        .mockResolvedValueOnce({
          rows: [{ onboarding_complete: true, is_verified: false }],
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
      [provider.id, onboarding.city, onboarding.cnic_number],
    );
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('doc_or_issue_type'),
      [provider.id, onboarding.cnic_number],
    );
    expect(notifications.notifyAdmins).toHaveBeenCalledOnce();
  });

  it('rejects onboarding for a category that does not exist', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }) };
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
    expect(client.query).toHaveBeenCalledOnce();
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
});
