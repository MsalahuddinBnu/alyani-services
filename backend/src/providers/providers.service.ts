import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from '../auth/auth.types.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { NearbyProvidersDto } from './dto/nearby-providers.dto.js';
import type { UpdateProviderStatusDto } from './dto/update-provider-status.dto.js';
import type { ProviderOnboardingDto } from './dto/provider-onboarding.dto.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { normalizeRatingDistribution } from '../reviews/rating-recalculator.js';

interface ProviderProfileRow extends QueryResultRow {
  is_locked: boolean;
  is_verified: boolean;
  skills_locked: boolean;
}

interface ProviderOnboardingStatusRow extends QueryResultRow {
  onboarding_complete: boolean;
  is_verified: boolean;
}

interface ProviderStatusRow extends QueryResultRow {
  is_online: boolean;
  city: string | null;
  portfolio_photo_urls?: string[];
  lat: number | null;
  lng: number | null;
}

interface ProviderDashboardRow extends QueryResultRow {
  is_online: boolean;
  is_verified: boolean;
  is_locked: boolean;
  onboarding_complete: boolean;
  city: string | null;
  portfolio_photo_urls?: string[];
  lat: number | null;
  lng: number | null;
}

interface CategoryRow extends QueryResultRow {
  id: number;
}

interface ProviderUserRow extends QueryResultRow {
  id: string;
}

interface NearbyProviderRow extends QueryResultRow {
  user_id: string;
  full_name: string;
  is_verified: boolean;
  is_online: boolean;
  city: string | null;
  rating_avg: string | number;
  average_rating?: string | number | null;
  total_reviews?: number | null;
  rating_distribution?: unknown;
  total_jobs: number;
  completed_jobs_count: number;
  portfolio_photo_urls?: string[];
  distance_km: number | null;
}

function isUniqueViolation(error: unknown): error is { code: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  );
}

@Injectable()
export class ProvidersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  async getMyStatus(user: AuthenticatedUser) {
    this.assertProvider(user);
    const [profileResult, categoryResult] = await Promise.all([
      this.database.query<ProviderDashboardRow>(
        `SELECT is_online, is_verified, is_locked, onboarding_complete, city,
                COALESCE(portfolio_photo_urls, '{}'::text[]) AS portfolio_photo_urls,
                ST_Y(current_location::geometry) AS lat,
                ST_X(current_location::geometry) AS lng
         FROM public.provider_profiles
         WHERE user_id = $1`,
        [user.id],
      ),
      this.database.query<CategoryRow>(
        `SELECT category_id AS id
         FROM public.provider_services
         WHERE provider_id = $1
         ORDER BY category_id ASC`,
        [user.id],
      ),
    ]);
    const profile = profileResult.rows[0];
    if (!profile) {
      throw new NotFoundException('Provider profile was not found.');
    }

    return {
      is_online: profile.is_online,
      is_verified: profile.is_verified,
      is_locked: profile.is_locked,
      onboarding_complete: profile.onboarding_complete,
      city: profile.city,
      portfolio_photo_urls: Array.isArray(profile.portfolio_photo_urls)
        ? profile.portfolio_photo_urls
        : [],
      current_location:
        profile.lat === null || profile.lng === null
          ? null
          : { lat: Number(profile.lat), lng: Number(profile.lng) },
      category_ids: categoryResult.rows.map((category) => category.id),
    };
  }

  async completeOnboarding(
    user: AuthenticatedUser,
    onboarding: ProviderOnboardingDto,
  ) {
    this.assertProvider(user);
    const phone = onboarding.phone.startsWith('03')
      ? `+92${onboarding.phone.slice(1)}`
      : onboarding.phone.trim();
    const fullName = onboarding.full_name.trim();
    const city = onboarding.city.trim();
    const cnicNumber = onboarding.cnic_number;
    if (fullName.length < 2 || city.length < 2) {
      throw new BadRequestException(
        'Full name and city must each contain at least two non-space characters.',
      );
    }
    if (
      onboarding.category_ids !== undefined &&
      onboarding.category_id !== undefined
    ) {
      throw new BadRequestException(
        'Provide category_ids or the legacy category_id, not both.',
      );
    }
    const categoryIds =
      onboarding.category_ids ??
      (onboarding.category_id === undefined ? [] : [onboarding.category_id]);
    if (
      categoryIds.length < 1 ||
      categoryIds.length > 2 ||
      new Set(categoryIds).size !== categoryIds.length
    ) {
      throw new BadRequestException(
        'Choose one or two distinct primary service skills.',
      );
    }

    try {
      return await this.database.transaction(async (client) => {
        const onboardingStatusResult =
          await client.query<ProviderOnboardingStatusRow>(
            `SELECT onboarding_complete, is_verified
             FROM public.provider_profiles
             WHERE user_id = $1
             FOR UPDATE`,
            [user.id],
          );
        const onboardingStatus = onboardingStatusResult.rows[0];
        if (!onboardingStatus) {
          throw new NotFoundException('Provider profile was not found.');
        }
        const existingKyc = await client.query<{ id: string }>(
          `SELECT id
           FROM public.kyc_and_disputes
           WHERE user_id = $1
             AND record_type = 'kyc_doc'
             AND status IN ('pending', 'approved', 'rejected')
           LIMIT 1`,
          [user.id],
        );
        if (
          onboardingStatus.onboarding_complete ||
          onboardingStatus.is_verified ||
          existingKyc.rows.length > 0
        ) {
          throw new ConflictException(
            'Provider onboarding and service skills are locked after KYC submission.',
          );
        }

        const categoryResult = await client.query<CategoryRow>(
          `SELECT id
           FROM public.service_categories
           WHERE id = ANY($1::int[]) AND is_active = TRUE`,
          [categoryIds],
        );
        if (categoryResult.rowCount !== categoryIds.length) {
          throw new BadRequestException(
            'All selected skills must be active service categories.',
          );
        }

        const phoneOwner = await client.query<ProviderUserRow>(
          `SELECT id FROM public.users WHERE phone = $1 AND id <> $2`,
          [phone, user.id],
        );
        if (phoneOwner.rows[0]) {
          throw new BadRequestException(
            'This phone number is already registered to another account.',
          );
        }

        const cnicOwner = await client.query<ProviderUserRow>(
          `SELECT user_id AS id
           FROM public.provider_profiles
           WHERE cnic_number = $1 AND user_id <> $2`,
          [cnicNumber, user.id],
        );
        if (cnicOwner.rows[0]) {
          throw new BadRequestException(
            'This CNIC number is already registered to another provider.',
          );
        }

        const userResult = await client.query<ProviderUserRow>(
          `UPDATE public.users
           SET phone = $2, full_name = $3
           WHERE id = $1 AND role = 'provider'
           RETURNING id`,
          [user.id, phone, fullName],
        );
        if (!userResult.rows[0]) {
          throw new NotFoundException('Provider account was not found.');
        }

        const profileResult = await client.query<ProviderDashboardRow>(
          `UPDATE public.provider_profiles
           SET city = $2, cnic_number = $3,
               portfolio_photo_urls = $4, onboarding_complete = TRUE,
               is_verified = FALSE, is_online = FALSE, updated_at = NOW()
           WHERE user_id = $1
           RETURNING is_online, is_verified, is_locked, onboarding_complete,
                     city, NULL::double precision AS lat,
                     NULL::double precision AS lng`,
          [user.id, city, cnicNumber, onboarding.portfolio_photo_urls ?? []],
        );
        if (!profileResult.rows[0]) {
          throw new NotFoundException('Provider profile was not found.');
        }

        await client.query(
          `DELETE FROM public.provider_services WHERE provider_id = $1`,
          [user.id],
        );
        await client.query(
          `INSERT INTO public.provider_services (provider_id, category_id)
           SELECT $1, unnest($2::int[])`,
          [user.id, categoryIds],
        );
        await client.query(
          `UPDATE public.kyc_and_disputes
           SET status = 'superseded'
           WHERE user_id = $1 AND record_type = 'kyc_doc' AND status = 'pending'`,
          [user.id],
        );
        const kycResult = await client.query(
          `INSERT INTO public.kyc_and_disputes (
             user_id, record_type, doc_or_issue_type, cnic_number
           )
           VALUES ($1, 'kyc_doc', 'cnic_number', $2)
           RETURNING id, cnic_number, status, created_at`,
          [user.id, cnicNumber],
        );

        await this.notifications.notifyAdmins(client, {
          title_en: 'New Provider KYC Approval',
          title_ur: 'پرووائیڈر کی نئی تصدیق',
          body_en: 'A provider completed onboarding and is waiting for KYC review.',
          body_ur: 'ایک پرووائیڈر نے اندراج مکمل کیا ہے اور تصدیق کا منتظر ہے۔',
        });

        return {
          onboarding_complete: profileResult.rows[0].onboarding_complete,
          is_verified: profileResult.rows[0].is_verified,
          kyc: kycResult.rows[0],
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'The phone number or CNIC is already registered to another account.',
        );
      }
      throw error;
    }
  }

  async updateStatus(
    user: AuthenticatedUser,
    update: UpdateProviderStatusDto,
  ) {
    this.assertProvider(user);
    const hasLat = update.lat !== undefined;
    const hasLng = update.lng !== undefined;
    if (hasLat !== hasLng) {
      throw new BadRequestException('lat and lng must be provided together.');
    }
    if (
      update.is_online === undefined &&
      !hasLat &&
      !hasLng &&
      update.category_ids === undefined
    ) {
      throw new BadRequestException('At least one provider status field is required.');
    }

    return this.database.transaction(async (client) => {
      const profileResult = await client.query<ProviderProfileRow>(
        `SELECT profile.is_locked, profile.is_verified,
                (
                  profile.is_verified
                  OR EXISTS (
                    SELECT 1
                    FROM public.kyc_and_disputes AS kyc
                    WHERE kyc.user_id = profile.user_id
                      AND kyc.record_type = 'kyc_doc'
                      AND kyc.status IN ('pending', 'approved', 'rejected')
                  )
                ) AS skills_locked
         FROM public.provider_profiles AS profile
         WHERE profile.user_id = $1
         FOR UPDATE`,
        [user.id],
      );
      const profile = profileResult.rows[0];
      if (!profile) {
        throw new NotFoundException('Provider profile was not found.');
      }
      if (update.is_online === true && profile.is_locked) {
        throw new ForbiddenException('Locked providers cannot go online.');
      }
      if (update.is_online === true && !profile.is_verified) {
        throw new ForbiddenException(
          'Providers must be approved before going online.',
        );
      }

      const categoryIds = update.category_ids;
      if (
        categoryIds !== undefined &&
        (categoryIds.length < 1 ||
          categoryIds.length > 2 ||
          new Set(categoryIds).size !== categoryIds.length)
      ) {
        throw new BadRequestException(
          'Choose one or two distinct primary service skills.',
        );
      }
      if (categoryIds !== undefined && profile.skills_locked) {
        const currentCategories = await client.query<CategoryRow>(
          `SELECT category_id AS id
           FROM public.provider_services
           WHERE provider_id = $1
           ORDER BY category_id ASC`,
          [user.id],
        );
        const currentIds = currentCategories.rows.map((category) => category.id);
        const requestedIds = [...categoryIds].sort((a, b) => a - b);
        if (
          currentIds.length !== requestedIds.length ||
          currentIds.some((id, index) => id !== requestedIds[index])
        ) {
          throw new ForbiddenException(
            'Service skills are locked after KYC submission; request an admin change.',
          );
        }
      } else if (categoryIds !== undefined) {
        const categories = await client.query<CategoryRow>(
          `SELECT id FROM public.service_categories
           WHERE id = ANY($1::int[])`,
          [categoryIds],
        );
        if (categories.rowCount !== categoryIds.length) {
          throw new BadRequestException(
            'All category_ids must refer to existing service categories.',
          );
        }
      }

      const trimmedCity = update.city?.trim();
      const statusResult = await client.query<ProviderStatusRow>(
        `UPDATE public.provider_profiles
         SET is_online = COALESCE($2, is_online),
             city = COALESCE(NULLIF($5::varchar, ''), city),
             current_location = CASE
               WHEN $3::double precision IS NOT NULL
                 AND $4::double precision IS NOT NULL
               THEN ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography
               ELSE current_location
             END,
             updated_at = NOW()
         WHERE user_id = $1
         RETURNING is_online,
                   city,
                   ST_Y(current_location::geometry) AS lat,
                   ST_X(current_location::geometry) AS lng`,
        [
          user.id,
          update.is_online ?? null,
          update.lat ?? null,
          update.lng ?? null,
          trimmedCity ?? null,
        ],
      );
      const status = statusResult.rows[0];
      if (!status) {
        throw new NotFoundException('Provider profile was not found.');
      }

      if (categoryIds !== undefined && !profile.skills_locked) {
        await client.query(
          'DELETE FROM public.provider_services WHERE provider_id = $1',
          [user.id],
        );
        if (categoryIds.length > 0) {
          await client.query(
            `INSERT INTO public.provider_services (provider_id, category_id)
             SELECT $1, unnest($2::int[])
             ON CONFLICT (provider_id, category_id) DO NOTHING`,
            [user.id, categoryIds],
          );
        }
      }

      const selectedCategories =
        categoryIds ??
        (
          await client.query<CategoryRow>(
            `SELECT category_id AS id FROM public.provider_services
             WHERE provider_id = $1 ORDER BY category_id`,
            [user.id],
          )
        ).rows.map((row) => row.id);

      return {
        is_online: status.is_online,
        city: status.city,
        current_location:
          status.lat === null || status.lng === null
            ? null
            : { lat: Number(status.lat), lng: Number(status.lng) },
        category_ids: selectedCategories,
      };
    });
  }

  async findNearby(query: NearbyProvidersDto) {
    const hasCoords = query.lat != null && query.lng != null;
    const city = query.city?.trim() || null;
    if (!hasCoords && !city) {
      return [];
    }

    if (hasCoords) {
      const radiusKm = query.radius_km ?? 10;
      const result = await this.database.query<NearbyProviderRow>(
        `SELECT pp.user_id,
                u.full_name,
                pp.is_verified,
                pp.is_online,
                pp.city,
                pp.rating_avg,
                pp.average_rating,
                pp.total_reviews,
                pp.rating_distribution,
                pp.total_jobs,
                GREATEST(
                  pp.total_jobs,
                  (
                    SELECT COUNT(*)::int
                    FROM public.bookings AS b
                    WHERE b.provider_id = pp.user_id
                      AND b.status = 'completed'
                  )
                ) AS completed_jobs_count,
                COALESCE(pp.portfolio_photo_urls, '{}'::text[]) AS portfolio_photo_urls,
                (
                  ((COALESCE(pp.average_rating, 0) * COALESCE(pp.total_reviews, 0) + 19.0)
                    / (COALESCE(pp.total_reviews, 0) + 5.0))
                  + 0.15 * LN(1 + COALESCE(pp.total_reviews, 0))
                  + COALESCE(recent_rev.recency_boost, 0)
                ) AS discovery_score,
                CASE
                  WHEN pp.current_location IS NOT NULL THEN
                    ST_Distance(
                      pp.current_location,
                      ST_SetSRID(
                        ST_MakePoint($2::double precision, $1::double precision),
                        4326
                      )::geography
                    ) / 1000
                  ELSE NULL
                END AS distance_km
         FROM public.provider_profiles AS pp
         JOIN public.users AS u ON u.id = pp.user_id
         JOIN public.provider_services AS ps ON ps.provider_id = pp.user_id
         JOIN public.service_categories AS sc ON sc.id = ps.category_id
         LEFT JOIN LATERAL (
           SELECT
             CASE
               WHEN MAX(r.created_at) > NOW() - INTERVAL '30 days' THEN 0.25
               WHEN MAX(r.created_at) > NOW() - INTERVAL '90 days' THEN 0.10
               ELSE 0
             END AS recency_boost
           FROM public.provider_reviews AS r
           WHERE r.provider_id = pp.user_id
             AND r.deleted_at IS NULL
             AND r.moderation_status <> 'hidden'
         ) AS recent_rev ON TRUE
         WHERE pp.is_verified = TRUE
           AND pp.is_locked = FALSE
           AND u.is_active = TRUE
           AND sc.is_active = TRUE
           AND ps.category_id = $3::int
           AND (
             (
               pp.current_location IS NOT NULL
               AND ST_DWithin(
                 pp.current_location,
                 ST_SetSRID(
                   ST_MakePoint($2::double precision, $1::double precision),
                   4326
                 )::geography,
                 $4::double precision * 1000
               )
             )
             OR (
               $5::text IS NOT NULL
               AND pp.city IS NOT NULL
               AND LOWER(TRIM(pp.city)) = LOWER(TRIM($5::text))
             )
           )
         ORDER BY pp.is_online DESC,
                  discovery_score DESC,
                  distance_km ASC NULLS LAST,
                  completed_jobs_count DESC`,
        [query.lat, query.lng, query.category_id, radiusKm, city],
      );

      return result.rows.map((provider) => {
        const totalReviews = Number(provider.total_reviews ?? 0);
        const avgRating =
          totalReviews > 0
            ? Number(provider.average_rating ?? provider.rating_avg ?? 0)
            : 0;
        return {
          user_id: provider.user_id,
          full_name: provider.full_name,
          is_verified: Boolean(provider.is_verified),
          is_online: Boolean(provider.is_online),
          city: provider.city ?? null,
          rating_avg: avgRating,
          average_rating: avgRating,
          total_reviews: totalReviews,
          rating_distribution: normalizeRatingDistribution(
            provider.rating_distribution,
          ),
          total_jobs: Number(
            provider.completed_jobs_count ?? provider.total_jobs ?? 0,
          ),
          completed_jobs_count: Number(
            provider.completed_jobs_count ?? provider.total_jobs ?? 0,
          ),
          portfolio_photo_urls: Array.isArray(provider.portfolio_photo_urls)
            ? provider.portfolio_photo_urls
            : [],
          distance_km:
            provider.distance_km === null ? null : Number(provider.distance_km),
        };
      });
    }

    const result = await this.database.query<NearbyProviderRow>(
      `SELECT pp.user_id,
              u.full_name,
              pp.is_verified,
              pp.is_online,
              pp.city,
              pp.rating_avg,
              pp.average_rating,
              pp.total_reviews,
              pp.rating_distribution,
              pp.total_jobs,
              GREATEST(
                pp.total_jobs,
                (
                  SELECT COUNT(*)::int
                  FROM public.bookings AS b
                  WHERE b.provider_id = pp.user_id
                    AND b.status = 'completed'
                )
              ) AS completed_jobs_count,
              COALESCE(pp.portfolio_photo_urls, '{}'::text[]) AS portfolio_photo_urls,
              (
                ((COALESCE(pp.average_rating, 0) * COALESCE(pp.total_reviews, 0) + 19.0)
                  / (COALESCE(pp.total_reviews, 0) + 5.0))
                + 0.15 * LN(1 + COALESCE(pp.total_reviews, 0))
                + COALESCE(recent_rev.recency_boost, 0)
              ) AS discovery_score,
              NULL::double precision AS distance_km
       FROM public.provider_profiles AS pp
       JOIN public.users AS u ON u.id = pp.user_id
       JOIN public.provider_services AS ps ON ps.provider_id = pp.user_id
       JOIN public.service_categories AS sc ON sc.id = ps.category_id
       LEFT JOIN LATERAL (
         SELECT
           CASE
             WHEN MAX(r.created_at) > NOW() - INTERVAL '30 days' THEN 0.25
             WHEN MAX(r.created_at) > NOW() - INTERVAL '90 days' THEN 0.10
             ELSE 0
           END AS recency_boost
         FROM public.provider_reviews AS r
         WHERE r.provider_id = pp.user_id
           AND r.deleted_at IS NULL
           AND r.moderation_status <> 'hidden'
       ) AS recent_rev ON TRUE
       WHERE pp.is_verified = TRUE
         AND pp.is_locked = FALSE
         AND u.is_active = TRUE
         AND sc.is_active = TRUE
         AND ps.category_id = $1
         AND pp.city IS NOT NULL
         AND LOWER(TRIM(pp.city)) = LOWER(TRIM($2))
       ORDER BY pp.is_online DESC, discovery_score DESC, completed_jobs_count DESC`,
      [query.category_id, city],
    );

    return result.rows.map((provider) => {
      const totalReviews = Number(provider.total_reviews ?? 0);
      const avgRating =
        totalReviews > 0
          ? Number(provider.average_rating ?? provider.rating_avg ?? 0)
          : 0;
      return {
        user_id: provider.user_id,
        full_name: provider.full_name,
        is_verified: Boolean(provider.is_verified),
        is_online: Boolean(provider.is_online),
        city: provider.city ?? null,
        rating_avg: avgRating,
        average_rating: avgRating,
        total_reviews: totalReviews,
        rating_distribution: normalizeRatingDistribution(
          provider.rating_distribution,
        ),
        total_jobs: Number(
          provider.completed_jobs_count ?? provider.total_jobs ?? 0,
        ),
        completed_jobs_count: Number(
          provider.completed_jobs_count ?? provider.total_jobs ?? 0,
        ),
        portfolio_photo_urls: Array.isArray(provider.portfolio_photo_urls)
          ? provider.portfolio_photo_urls
          : [],
        distance_km: null,
      };
    });
  }

  private assertProvider(user: AuthenticatedUser): void {
    if (user.role !== AuthRole.Provider) {
      throw new ForbiddenException('This route is only available to providers.');
    }
  }
}
