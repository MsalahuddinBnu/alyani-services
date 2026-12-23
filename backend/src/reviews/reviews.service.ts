import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { AuthRole } from '../auth/auth.types.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import type { CreateReviewDto } from './dto/create-review.dto.js';
import type { ListReviewsQueryDto } from './dto/list-reviews.dto.js';
import type { UpdateReviewDto } from './dto/update-review.dto.js';
import {
  maskCustomerDisplayName,
  normalizeRatingDistribution,
  recalculateProviderRating,
  sanitizeReviewText,
} from './rating-recalculator.js';
import type {
  ProviderRatingAggregate,
  RatingDistribution,
} from './rating-recalculator.js';

interface BookingForReviewRow extends QueryResultRow {
  id: string;
  customer_id: string;
  provider_id: string | null;
  status: string;
}

interface ReviewRow extends QueryResultRow {
  id: string;
  booking_id: string;
  customer_id: string;
  provider_id: string;
  rating: number;
  review_text: string | null;
  is_verified: boolean;
  moderation_status: 'active' | 'hidden' | 'reported';
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}

interface ProviderSummaryProfileRow extends QueryResultRow {
  user_id: string;
  full_name: string;
  city: string | null;
  is_verified: boolean;
  average_rating: string | number;
  total_reviews: number;
  rating_distribution: unknown;
}

interface PublicReviewListRow extends QueryResultRow {
  id: string;
  booking_id: string;
  category_name: string;
  customer_full_name: string;
  rating: number;
  review_text: string | null;
  is_verified: boolean;
  moderation_status: 'active' | 'hidden' | 'reported';
  created_at: Date;
  updated_at: Date;
}

interface CountRow extends QueryResultRow {
  total_items: number;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}

@Injectable()
export class ReviewsService {
  constructor(private readonly database: DatabaseService) {}

  async create(user: AuthenticatedUser, dto: CreateReviewDto) {
    if (user.role !== AuthRole.Customer) {
      throw new ForbiddenException(
        'Only customers can submit verified service reviews.',
      );
    }

    try {
      return await this.database.transaction(async (client) => {
        const bookingResult = await client.query<BookingForReviewRow>(
          `SELECT id, customer_id, provider_id, status
           FROM public.bookings
           WHERE id = $1::uuid
           FOR UPDATE`,
          [dto.booking_id],
        );
        const booking = bookingResult.rows[0];
        if (!booking) {
          throw new NotFoundException('Booking was not found.');
        }
        if (booking.customer_id !== user.id) {
          throw new ForbiddenException(
            'Only the customer who placed this booking can review it.',
          );
        }
        if (booking.status !== 'completed') {
          throw new ConflictException(
            'Reviews can only be submitted for completed bookings.',
          );
        }
        if (!booking.provider_id || booking.provider_id === user.id) {
          throw new ConflictException(
            'No eligible provider was assigned to this booking.',
          );
        }

        const existingResult = await client.query<{ id: string }>(
          `SELECT id
           FROM public.provider_reviews
           WHERE booking_id = $1::uuid
           LIMIT 1`,
          [booking.id],
        );
        if (existingResult.rows[0]) {
          throw new ConflictException(
            'Only one verified review can be submitted per completed booking.',
          );
        }

        const sanitizedText = sanitizeReviewText(dto.review_text);
        const insertedResult = await client.query<ReviewRow>(
          `INSERT INTO public.provider_reviews (
             booking_id, customer_id, provider_id, rating, review_text,
             is_verified, moderation_status
           )
           VALUES ($1::uuid, $2::uuid, $3::uuid, $4::int, $5::text, TRUE, 'active')
           RETURNING id, booking_id, customer_id, provider_id, rating,
                     review_text, is_verified, moderation_status,
                     created_at, updated_at`,
          [booking.id, user.id, booking.provider_id, dto.rating, sanitizedText],
        );
        const created = insertedResult.rows[0];
        if (!created) {
          throw new Error('Review insert returned no row.');
        }

        const aggregate = await recalculateProviderRating(
          client,
          booking.provider_id,
        );

        return {
          review: this.toCustomerOwnedReview(created),
          provider_rating: aggregate,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Only one verified review can be submitted per completed booking.',
        );
      }
      throw error;
    }
  }

  async update(
    user: AuthenticatedUser,
    reviewId: string,
    dto: UpdateReviewDto,
  ) {
    if (user.role !== AuthRole.Customer) {
      throw new ForbiddenException(
        'Only the customer who wrote a review can edit it.',
      );
    }
    if (dto.rating === undefined && dto.review_text === undefined) {
      throw new BadRequestException(
        'Provide a star rating or written review to update.',
      );
    }

    return this.database.transaction(async (client) => {
      const existingResult = await client.query<ReviewRow>(
        `SELECT id, booking_id, customer_id, provider_id, rating,
                review_text, is_verified, moderation_status,
                created_at, updated_at, deleted_at
         FROM public.provider_reviews
         WHERE id = $1::uuid AND deleted_at IS NULL
         FOR UPDATE`,
        [reviewId],
      );
      const existing = existingResult.rows[0];
      if (!existing) {
        throw new NotFoundException('Review was not found.');
      }
      if (existing.customer_id !== user.id) {
        throw new ForbiddenException('You can only edit your own reviews.');
      }

      const nextRating = dto.rating ?? existing.rating;
      const nextText =
        dto.review_text === undefined
          ? existing.review_text
          : sanitizeReviewText(dto.review_text);

      const updatedResult = await client.query<ReviewRow>(
        `UPDATE public.provider_reviews
         SET rating = $2::int,
             review_text = $3::text,
             updated_at = NOW()
         WHERE id = $1::uuid
         RETURNING id, booking_id, customer_id, provider_id, rating,
                   review_text, is_verified, moderation_status,
                   created_at, updated_at`,
        [reviewId, nextRating, nextText],
      );
      const updated = updatedResult.rows[0];
      if (!updated) {
        throw new Error('Review update returned no row.');
      }

      const aggregate = await recalculateProviderRating(
        client,
        existing.provider_id,
      );

      return {
        review: this.toCustomerOwnedReview(updated),
        provider_rating: aggregate,
      };
    });
  }

  async remove(user: AuthenticatedUser, reviewId: string) {
    if (user.role !== AuthRole.Customer) {
      throw new ForbiddenException(
        'Only the customer who wrote a review can delete it.',
      );
    }

    return this.database.transaction(async (client) => {
      const existingResult = await client.query<ReviewRow>(
        `SELECT id, booking_id, customer_id, provider_id, rating,
                review_text, is_verified, moderation_status,
                created_at, updated_at, deleted_at
         FROM public.provider_reviews
         WHERE id = $1::uuid AND deleted_at IS NULL
         FOR UPDATE`,
        [reviewId],
      );
      const existing = existingResult.rows[0];
      if (!existing) {
        throw new NotFoundException('Review was not found.');
      }
      if (existing.customer_id !== user.id) {
        throw new ForbiddenException('You can only delete your own reviews.');
      }

      await client.query(
        `UPDATE public.provider_reviews
         SET deleted_at = NOW(),
             updated_at = NOW()
         WHERE id = $1::uuid`,
        [reviewId],
      );

      const aggregate = await recalculateProviderRating(
        client,
        existing.provider_id,
      );

      return {
        deleted: true,
        review_id: reviewId,
        provider_rating: aggregate,
      };
    });
  }

  async reportReview(
    user: AuthenticatedUser,
    reviewId: string,
    reason?: string,
  ) {
    if (user.role !== AuthRole.Customer && user.role !== AuthRole.Provider) {
      throw new ForbiddenException('Only booking participants can flag a review.');
    }

    return this.database.transaction(async (client) => {
      const existingResult = await client.query<ReviewRow>(
        `SELECT id, booking_id, customer_id, provider_id, moderation_status
         FROM public.provider_reviews
         WHERE id = $1::uuid AND deleted_at IS NULL
         FOR UPDATE`,
        [reviewId],
      );
      const existing = existingResult.rows[0];
      if (!existing) {
        throw new NotFoundException('Review was not found.');
      }
      if (
        existing.provider_id !== user.id &&
        existing.customer_id !== user.id
      ) {
        throw new ForbiddenException(
          'You can only flag reviews related to your own bookings.',
        );
      }

      if (existing.moderation_status === 'hidden') {
        return {
          id: existing.id,
          moderation_status: 'hidden',
        };
      }

      const cleanedReason = reason?.trim() || 'Reported for admin moderation';
      await client.query(
        `UPDATE public.provider_reviews
         SET moderation_status = 'reported',
             moderation_reason = $2::text,
             updated_at = NOW()
         WHERE id = $1::uuid`,
        [reviewId, cleanedReason],
      );
      await client.query(
        `INSERT INTO public.provider_review_moderation_audit (
           review_id, admin_user_id, previous_status, new_status, reason
         )
         VALUES ($1::uuid, NULL, $2::text, 'reported', $3::text)`,
        [reviewId, existing.moderation_status, cleanedReason],
      );

      return {
        id: reviewId,
        moderation_status: 'reported' as const,
      };
    });
  }

  async getProviderSummary(
    user: AuthenticatedUser,
    query: ListReviewsQueryDto,
  ) {
    if (user.role !== AuthRole.Provider) {
      throw new ForbiddenException(
        'Reviews analytics summary is only available to providers.',
      );
    }
    return this.getPublicProviderReviews(user.id, query);
  }

  async getPublicProviderReviews(
    providerId: string,
    query: ListReviewsQueryDto = {},
  ): Promise<{
    provider_id: string;
    full_name: string;
    city: string | null;
    is_verified: boolean;
    average_rating: number;
    total_reviews: number;
    rating_distribution: RatingDistribution;
    reviews: Array<{
      id: string;
      booking_id: string;
      category_name: string;
      customer_label: string;
      rating: number;
      review_text: string | null;
      is_verified: boolean;
      moderation_status: 'active' | 'hidden' | 'reported';
      created_at: Date;
      updated_at: Date;
    }>;
    pagination: {
      page: number;
      limit: number;
      total_items: number;
      total_pages: number;
    };
  }> {
    const profileResult = await this.database.query<ProviderSummaryProfileRow>(
      `SELECT pp.user_id, u.full_name, pp.city, pp.is_verified,
              pp.average_rating, pp.total_reviews, pp.rating_distribution
       FROM public.provider_profiles AS pp
       JOIN public.users AS u ON u.id = pp.user_id
       WHERE pp.user_id = $1::uuid`,
      [providerId],
    );
    const profile = profileResult.rows[0];
    if (!profile) {
      throw new NotFoundException('Provider profile was not found.');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const offset = (page - 1) * limit;
    const sort = query.sort ?? 'recent';
    const orderClause =
      sort === 'highest'
        ? 'r.rating DESC, r.created_at DESC, r.id DESC'
        : sort === 'lowest'
          ? 'r.rating ASC, r.created_at DESC, r.id DESC'
          : 'r.created_at DESC, r.id DESC';

    const countResult = await this.database.query<CountRow>(
      `SELECT COUNT(*)::int AS total_items
       FROM public.provider_reviews
       WHERE provider_id = $1::uuid
         AND deleted_at IS NULL
         AND moderation_status <> 'hidden'`,
      [providerId],
    );
    const totalItems = Number(countResult.rows[0]?.total_items ?? 0);

    const reviewsResult = await this.database.query<PublicReviewListRow>(
      `SELECT r.id, r.booking_id,
              COALESCE(sc.name_en, 'Service') AS category_name,
              customer.full_name AS customer_full_name,
              r.rating, r.review_text, r.is_verified,
              r.moderation_status, r.created_at, r.updated_at
       FROM public.provider_reviews AS r
       JOIN public.users AS customer ON customer.id = r.customer_id
       JOIN public.bookings AS b ON b.id = r.booking_id
       LEFT JOIN public.service_categories AS sc ON sc.id = b.category_id
       WHERE r.provider_id = $1::uuid
         AND r.deleted_at IS NULL
         AND r.moderation_status <> 'hidden'
       ORDER BY ${orderClause}
       LIMIT $2::int OFFSET $3::int`,
      [providerId, limit, offset],
    );

    const totalReviews = Number(profile.total_reviews ?? 0);
    const averageRating =
      totalReviews === 0 ? 0 : Number(profile.average_rating ?? 0);
    const summary: ProviderRatingAggregate = {
      average_rating: averageRating,
      total_reviews: totalReviews,
      rating_distribution: normalizeRatingDistribution(
        profile.rating_distribution,
      ),
    };

    return {
      provider_id: profile.user_id,
      full_name: profile.full_name,
      city: profile.city ?? null,
      is_verified: Boolean(profile.is_verified),
      ...summary,
      reviews: reviewsResult.rows.map((row) => ({
        id: row.id,
        booking_id: row.booking_id,
        category_name: row.category_name,
        customer_label: maskCustomerDisplayName(row.customer_full_name),
        rating: Number(row.rating),
        review_text: sanitizeReviewText(row.review_text),
        is_verified: Boolean(row.is_verified),
        moderation_status: row.moderation_status,
        created_at: row.created_at,
        updated_at: row.updated_at,
      })),
      pagination: {
        page,
        limit,
        total_items: totalItems,
        total_pages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  private toCustomerOwnedReview(row: ReviewRow) {
    return {
      id: row.id,
      booking_id: row.booking_id,
      provider_id: row.provider_id,
      rating: Number(row.rating),
      review_text: sanitizeReviewText(row.review_text),
      is_verified: Boolean(row.is_verified),
      moderation_status: row.moderation_status,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }
}
