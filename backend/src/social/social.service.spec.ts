import { AuthRole } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SocialService } from './social.service.js';

describe('SocialService anti-bypass phone masking', () => {
  const customer = { id: 'customer-id', phone: null, role: AuthRole.Customer };

  it('masks Pakistani phone numbers in chat before booking is accepted', async () => {
    const database = {
      query: vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-1',
              customer_id: customer.id,
              provider_id: null,
              category_id: 7,
              status: 'searching',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'msg-1',
              booking_id: 'booking-1',
              sender_id: customer.id,
              content:
                'Call me on [Phone hidden until booking accepted] or [Phone hidden until booking accepted]',
              created_at: new Date(),
            },
          ],
        }),
    };
    const service = new SocialService(
      database as never as DatabaseService,
      { notifyAdmins: vi.fn() } as never as NotificationsService,
    );

    await service.sendMessage(customer, 'booking-1', {
      content: 'Call me on 0300-1234567 or +92 321 7654321',
    });

    expect(database.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO public.messages'),
      [
        'booking-1',
        customer.id,
        'Call me on [Phone hidden until booking accepted] or [Phone hidden until booking accepted]',
      ],
    );
  });
});
