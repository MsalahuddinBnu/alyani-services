import {
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { AuthRole } from '../auth/auth.types.js';
import type { DatabaseService } from '../database/database.service.js';
import { ReviewsService } from './reviews.service.js';

describe('ReviewsService', () => {
  const customer = {
    id: 'customer-1',
    phone: '+923001112233',
    role: AuthRole.Customer,
  };
  const provider = {
    id: 'provider-1',
    phone: '+923004445566',
    role: AuthRole.Provider,
  };

  it('creates a verified review for a completed booking, sanitizes phone text, and recalculates aggregates', async () => {
    const now = new Date('2026-12-23T12:00:00Z');
    const clientQuery = vi
      .fn()
      // 1: Lock booking
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'booking-1',
            customer_id: customer.id,
            provider_id: provider.id,
            status: 'completed',
          },
        ],
      })
      // 2: Duplicate check
      .mockResolvedValueOnce({ rows: [] })
      // 3: Insert review
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'review-1',
            booking_id: 'booking-1',
            customer_id: customer.id,
            provider_id: provider.id,
            rating: 5,
            review_text: 'Great service call [Private contact removed]',
            is_verified: true,
            moderation_status: 'active',
            created_at: now,
            updated_at: now,
          },
        ],
      })
      // 4: Recalculate aggregate
      .mockResolvedValueOnce({
        rows: [
          {
            total_reviews: 4,
            average_rating: '4.75',
            star_1: 0,
            star_2: 0,
            star_3: 0,
            star_4: 1,
            star_5: 3,
          },
        ],
      })
      // 5: Update provider_profiles
      .mockResolvedValueOnce({ rows: [] });

    const service = new ReviewsService({
      transaction: (work: (c: never) => Promise<unknown>) =>
        work({ query: clientQuery } as never),
    } as never as DatabaseService);

    const created = await service.create(customer, {
      booking_id: 'booking-1',
      rating: 5,
      review_text: 'Great service call 03001234567',
    });

    expect(created.review.rating).toBe(5);
    expect(created.review.review_text).not.toContain('03001234567');
    expect(created.provider_rating).toEqual({
      average_rating: 4.75,
      total_reviews: 4,
      rating_distribution: { '1': 0, '2': 0, '3': 0, '4': 1, '5': 3 },
    });
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining('SET average_rating = $2::numeric'),
      [
        provider.id,
        '4.75',
        4,
        JSON.stringify({ '1': 0, '2': 0, '3': 0, '4': 1, '5': 3 }),
      ],
    );
  });

  it('rejects incomplete bookings, unauthorized customers, provider self-ratings, and duplicates', async () => {
    const providerService = new ReviewsService({
      transaction: vi.fn(),
    } as never as DatabaseService);
    await expect(
      providerService.create(provider, {
        booking_id: 'booking-1',
        rating: 5,
      }),
    ).rejects.toThrow(ForbiddenException);

    const incompleteService = new ReviewsService({
      transaction: (work: (c: never) => Promise<unknown>) =>
        work({
          query: vi.fn().mockResolvedValueOnce({
            rows: [
              {
                id: 'booking-1',
                customer_id: customer.id,
                provider_id: provider.id,
                status: 'in_progress',
              },
            ],
          }),
        } as never),
    } as never as DatabaseService);
    await expect(
      incompleteService.create(customer, { booking_id: 'booking-1', rating: 5 }),
    ).rejects.toThrow(ConflictException);

    const otherCustomerService = new ReviewsService({
      transaction: (work: (c: never) => Promise<unknown>) =>
        work({
          query: vi.fn().mockResolvedValueOnce({
            rows: [
              {
                id: 'booking-1',
                customer_id: 'different-customer',
                provider_id: provider.id,
                status: 'completed',
              },
            ],
          }),
        } as never),
    } as never as DatabaseService);
    await expect(
      otherCustomerService.create(customer, {
        booking_id: 'booking-1',
        rating: 5,
      }),
    ).rejects.toThrow(ForbiddenException);

    const duplicateService = new ReviewsService({
      transaction: (work: (c: never) => Promise<unknown>) =>
        work({
          query: vi
            .fn()
            .mockResolvedValueOnce({
              rows: [
                {
                  id: 'booking-1',
                  customer_id: customer.id,
                  provider_id: provider.id,
                  status: 'completed',
                },
              ],
            })
            .mockResolvedValueOnce({ rows: [{ id: 'existing-review' }] }),
        } as never),
    } as never as DatabaseService);
    await expect(
      duplicateService.create(customer, { booking_id: 'booking-1', rating: 4 }),
    ).rejects.toThrow(ConflictException);
  });

  it('recalculates average rating accurately on review edit and soft delete (resetting to 0 when none remain)', async () => {
    const clientQuery = vi
      .fn()
      // Edit calls
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'review-1',
            booking_id: 'booking-1',
            customer_id: customer.id,
            provider_id: provider.id,
            rating: 5,
            review_text: 'Old',
            moderation_status: 'active',
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'review-1',
            booking_id: 'booking-1',
            customer_id: customer.id,
            provider_id: provider.id,
            rating: 3,
            review_text: 'Updated',
            is_verified: true,
            moderation_status: 'active',
            created_at: new Date(),
            updated_at: new Date(),
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            total_reviews: 1,
            average_rating: '3.00',
            star_1: 0,
            star_2: 0,
            star_3: 1,
            star_4: 0,
            star_5: 0,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      // Delete calls
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'review-1',
            booking_id: 'booking-1',
            customer_id: customer.id,
            provider_id: provider.id,
            moderation_status: 'active',
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            total_reviews: 0,
            average_rating: '0.00',
            star_1: 0,
            star_2: 0,
            star_3: 0,
            star_4: 0,
            star_5: 0,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const service = new ReviewsService({
      transaction: (work: (c: never) => Promise<unknown>) =>
        work({ query: clientQuery } as never),
    } as never as DatabaseService);

    const edited = await service.update(customer, 'review-1', {
      rating: 3,
      review_text: 'Updated',
    });
    expect(edited.provider_rating.average_rating).toBe(3);

    const removed = await service.remove(customer, 'review-1');
    expect(removed.deleted).toBe(true);
    expect(removed.provider_rating).toEqual({
      average_rating: 0,
      total_reviews: 0,
      rating_distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    });
  });

  it('protects customer privacy and supports sorting and pagination in review summaries', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            user_id: provider.id,
            full_name: 'Ustad Tariq',
            city: 'Lahore',
            is_verified: true,
            average_rating: '0.00',
            total_reviews: 0,
            rating_distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ total_items: 1 }] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'rev-1',
            booking_id: 'booking-1',
            category_name: 'Electrician',
            customer_full_name: 'Muhammad Bilal',
            rating: 5,
            review_text: 'Call me at +923001234567 — punctual and clean!',
            is_verified: true,
            moderation_status: 'active',
            created_at: new Date(),
            updated_at: new Date(),
          },
        ],
      });

    const service = new ReviewsService({ query } as never as DatabaseService);
    const summary = await service.getProviderSummary(provider, {
      sort: 'highest',
      page: 2,
      limit: 5,
    });

    expect(summary.average_rating).toBe(0);
    expect(summary.total_reviews).toBe(0);
    expect(summary.reviews[0]?.customer_label).toBe('Muhammad B.');
    expect(summary.reviews[0]?.review_text).not.toContain('3001234567');
    expect(summary.reviews[0]).not.toHaveProperty('customer_phone');
    expect(summary.reviews[0]).not.toHaveProperty('address_text');
    expect(query.mock.calls[2]?.[0]).toContain(
      'ORDER BY r.rating DESC, r.created_at DESC, r.id DESC',
    );
    expect(query.mock.calls[2]?.[1]).toEqual([provider.id, 5, 5]);
  });
});
