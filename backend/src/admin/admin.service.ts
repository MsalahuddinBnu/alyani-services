import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import {
  maskCustomerDisplayName,
  recalculateProviderRating,
  sanitizeReviewText,
} from '../reviews/rating-recalculator.js';
import type { ModerateReviewDto } from './dto/moderate-review.dto.js';
import { KycDecision } from './dto/review-kyc.dto.js';
import type { ReviewKycDto } from './dto/review-kyc.dto.js';
import type { UpdateCategoryCommissionDto } from './dto/update-category-commission.dto.js';
import type { UpdateCommissionSettingsDto } from './dto/update-commission-settings.dto.js';
import type { UpdateProviderCommissionLimitsDto } from './dto/update-provider-commission-limits.dto.js';
import { WalletService } from '../wallet/wallet.service.js';
import type { SettleWalletDto } from '../wallet/dto/settle-wallet.dto.js';

interface AdminCategoryRow extends QueryResultRow {
  id: number;
  slug: string;
  name_en: string;
  name_ur: string;
  pricing_mode: string;
  base_visit_fee_pkr: string;
  commission_rate_pct: string;
  is_active: boolean;
}

interface AdminProviderRow extends QueryResultRow {
  user_id: string;
  full_name: string;
  phone: string | null;
  category_ids: number[];
  wallet_balance_pkr: string;
  picked_customers_count: number;
  commission_block_limit_pkr: string | null;
  commission_block_limit_picked_count: number | null;
  commission_block_limit_pkr_override: string | null;
  commission_block_limit_picked_count_override: number | null;
  is_verified: boolean;
  is_locked: boolean;
  is_online: boolean;
  portfolio_photo_urls?: string[];
}

interface ProviderLockRow extends QueryResultRow {
  user_id: string;
  is_locked: boolean;
  is_online: boolean;
  wallet_balance_pkr: string;
  picked_customers_count: number;
}

interface ServiceCategoryIdRow extends QueryResultRow {
  id: number;
}

interface CommissionSettingsRow extends QueryResultRow {
  commission_block_limit_pkr: string | null;
  commission_block_limit_picked_count: number | null;
  flat_lead_fee_pkr: string;
}

interface ProviderCommissionProfileRow extends QueryResultRow {
  wallet_balance_pkr: string;
  picked_customers_count: number;
  commission_block_limit_pkr: string | null;
  commission_block_limit_picked_count: number | null;
  global_commission_block_limit_pkr: string | null;
  global_commission_block_limit_picked_count: number | null;
  is_locked: boolean;
}

interface CategoryRow extends QueryResultRow {
  id: number;
  commission_rate_pct: string;
  base_visit_fee_pkr: string;
}

interface AdminBookingRow extends QueryResultRow {
  id: string;
  category_name: string;
  pricing_mode: string;
  status: string;
  address_text: string;
  customer_name: string;
  provider_name: string | null;
  offered_price_pkr: string | null;
  quoted_price_pkr: string | null;
  agreed_price_pkr: string | null;
  created_at: Date;
  completed_at: Date | null;
  photo_urls?: string[];
}

export interface PendingKycRow extends QueryResultRow {
  id: string;
  user_id: string;
  phone: string | null;
  full_name: string;
  city: string | null;
  category_name: string | null;
  cnic_number: string | null;
  status: string;
  created_at: Date;
}

interface KycRecordRow extends QueryResultRow {
  id: string;
  user_id: string;
  record_type: string;
  status: string;
}

interface AdminReviewRow extends QueryResultRow {
  id: string;
  booking_id: string;
  provider_id: string;
  category_name: string;
  booking_city: string | null;
  customer_full_name: string;
  provider_name: string;
  provider_average_rating: string | number;
  provider_total_reviews: number;
  rating: number;
  review_text: string | null;
  is_verified: boolean;
  moderation_status: 'active' | 'hidden' | 'reported';
  moderation_reason: string | null;
  moderated_at: Date | null;
  created_at: Date;
  updated_at: Date;
  audit_trail: unknown;
}

interface ReviewModerationLockRow extends QueryResultRow {
  id: string;
  provider_id: string;
  rating: number;
  moderation_status: 'active' | 'hidden' | 'reported';
}

@Injectable()
export class AdminService {
  constructor(
    private readonly database: DatabaseService,
    private readonly notifications: NotificationsService,
    private readonly walletService: WalletService,
  ) {}

  async getCategories() {
    const result = await this.database.query<AdminCategoryRow>(
      `SELECT id, slug, name_en, name_ur, pricing_mode, base_visit_fee_pkr,
              commission_rate_pct, is_active
       FROM public.service_categories
       ORDER BY id ASC`,
    );
    return result.rows.map((category) => ({
      ...category,
      base_visit_fee_pkr: Number(category.base_visit_fee_pkr),
      commission_rate_pct: Number(category.commission_rate_pct),
    }));
  }

  async getProviders() {
    const result = await this.database.query<AdminProviderRow>(
      `SELECT profile.user_id, users.full_name, users.phone,
              profile.wallet_balance_pkr, profile.picked_customers_count,
              COALESCE(
                profile.commission_block_limit_pkr,
                settings.commission_block_limit_pkr
              ) AS commission_block_limit_pkr,
              COALESCE(
                profile.commission_block_limit_picked_count,
                settings.commission_block_limit_picked_count
              ) AS commission_block_limit_picked_count,
              profile.commission_block_limit_pkr
                AS commission_block_limit_pkr_override,
              profile.commission_block_limit_picked_count
                AS commission_block_limit_picked_count_override,
              ARRAY(
                SELECT provider_service.category_id
                FROM public.provider_services AS provider_service
                WHERE provider_service.provider_id = profile.user_id
                ORDER BY provider_service.category_id ASC
              ) AS category_ids,
              profile.is_verified, profile.is_locked, profile.is_online,
              COALESCE(profile.portfolio_photo_urls, '{}'::text[])
                AS portfolio_photo_urls
       FROM public.provider_profiles AS profile
       JOIN public.users AS users ON users.id = profile.user_id
       CROSS JOIN public.platform_commission_settings AS settings
       WHERE users.role = 'provider'
       ORDER BY users.full_name ASC, users.phone ASC`,
    );
    return result.rows.map((provider) => ({
      ...provider,
      wallet_balance_pkr: Number(provider.wallet_balance_pkr),
      commission_block_limit_pkr:
        provider.commission_block_limit_pkr === null
          ? null
          : Number(provider.commission_block_limit_pkr),
      commission_block_limit_pkr_override:
        provider.commission_block_limit_pkr_override === null
          ? null
          : Number(provider.commission_block_limit_pkr_override),
      portfolio_photo_urls: Array.isArray(provider.portfolio_photo_urls)
        ? provider.portfolio_photo_urls
        : [],
    }));
  }

  async getBookings() {
    const result = await this.database.query<AdminBookingRow>(
      `SELECT b.id, category.name_en AS category_name, b.pricing_mode,
              b.status, b.address_text, customer.full_name AS customer_name,
              provider.full_name AS provider_name, b.offered_price_pkr,
              b.quoted_price_pkr, b.agreed_price_pkr, b.created_at,
              b.completed_at,
              COALESCE(b.photo_urls, '{}'::text[]) AS photo_urls
       FROM public.bookings AS b
       JOIN public.service_categories AS category ON category.id = b.category_id
       JOIN public.users AS customer ON customer.id = b.customer_id
       LEFT JOIN public.users AS provider ON provider.id = b.provider_id
       ORDER BY b.created_at DESC, b.id DESC
       LIMIT 100`,
    );
    return result.rows.map((booking) => ({
      ...booking,
      offered_price_pkr:
        booking.offered_price_pkr === null
          ? null
          : Number(booking.offered_price_pkr),
      quoted_price_pkr:
        booking.quoted_price_pkr === null
          ? null
          : Number(booking.quoted_price_pkr),
      agreed_price_pkr:
        booking.agreed_price_pkr === null
          ? null
          : Number(booking.agreed_price_pkr),
      photo_urls: Array.isArray(booking.photo_urls) ? booking.photo_urls : [],
    }));
  }

  async deleteBookings(bookingIds: string[], adminUserId: string) {
    return this.database.transaction(async (client) => {
      for (const bookingId of bookingIds) {
        const bookingResult = await client.query<{
          id: string;
          booking_snapshot: Record<string, unknown>;
        }>(
          `SELECT b.id, to_jsonb(b) - 'photo_urls' AS booking_snapshot
           FROM public.bookings AS b
           WHERE b.id = $1
           FOR UPDATE`,
          [bookingId],
        );
        const booking = bookingResult.rows[0];
        if (!booking) {
          throw new NotFoundException(`Booking ${bookingId} was not found.`);
        }

        const financialRecords = await client.query<{ id: string }>(
          `SELECT id
           FROM public.wallet_ledger
           WHERE booking_id = $1
           LIMIT 1`,
          [bookingId],
        );
        if (financialRecords.rows.length > 0) {
          throw new ConflictException(
            `Booking ${bookingId} has financial records and cannot be deleted.`,
          );
        }

        await client.query(
          `INSERT INTO public.admin_booking_deletion_audit (
             booking_id, admin_user_id, booking_snapshot
           )
           VALUES ($1, $2, $3::jsonb)`,
          [bookingId, adminUserId, JSON.stringify(booking.booking_snapshot)],
        );
        await client.query(
          `UPDATE public.kyc_and_disputes
           SET booking_id = NULL
           WHERE booking_id = $1`,
          [bookingId],
        );
        await client.query(
          `DELETE FROM public.booking_bids WHERE booking_id = $1`,
          [bookingId],
        );
        await client.query(
          `DELETE FROM public.messages WHERE booking_id = $1`,
          [bookingId],
        );
        await client.query(
          `DELETE FROM public.booking_provider_requests WHERE booking_id = $1`,
          [bookingId],
        );
        await client.query(
          `DELETE FROM public.bookings WHERE id = $1`,
          [bookingId],
        );
      }

      return { success: true, deleted_count: bookingIds.length };
    });
  }

  settleProvider(userId: string, payment: SettleWalletDto) {
    return this.walletService.settleProvider(userId, payment);
  }

  settleAndUnlockProvider(userId: string, payment: SettleWalletDto) {
    return this.walletService.settleAndUnlockProvider(userId, payment);
  }

  async setProviderLock(userId: string, isLocked: boolean) {
    const result = await this.database.query<ProviderLockRow>(
      `UPDATE public.provider_profiles
       SET is_locked = $2,
           is_online = CASE WHEN $2 THEN FALSE ELSE is_online END,
           updated_at = NOW()
       WHERE user_id = $1
       RETURNING user_id, is_locked, is_online, wallet_balance_pkr,
                 picked_customers_count`,
      [userId, isLocked],
    );
    const profile = result.rows[0];
    if (!profile) {
      throw new NotFoundException('Provider profile was not found.');
    }
    return {
      ...profile,
      wallet_balance_pkr: Number(profile.wallet_balance_pkr),
    };
  }

  async updateProviderSkills(userId: string, categoryIds: number[]) {
    if (
      categoryIds.length < 1 ||
      categoryIds.length > 2 ||
      new Set(categoryIds).size !== categoryIds.length
    ) {
      throw new BadRequestException(
        'Choose one or two distinct primary service skills.',
      );
    }
    return this.database.transaction(async (client) => {
      const provider = await client.query<ProviderLockRow>(
        `SELECT user_id, is_locked, is_online, wallet_balance_pkr,
                picked_customers_count
         FROM public.provider_profiles
         WHERE user_id = $1
         FOR UPDATE`,
        [userId],
      );
      if (!provider.rows[0]) {
        throw new NotFoundException('Provider profile was not found.');
      }

      const categories = await client.query<ServiceCategoryIdRow>(
        `SELECT id
         FROM public.service_categories
         WHERE id = ANY($1::int[]) AND is_active = TRUE`,
        [categoryIds],
      );
      if (categories.rowCount !== categoryIds.length) {
        throw new BadRequestException(
          'All selected skills must be active service categories.',
        );
      }

      await client.query(
        `DELETE FROM public.provider_services WHERE provider_id = $1`,
        [userId],
      );
      await client.query(
        `INSERT INTO public.provider_services (provider_id, category_id)
         SELECT $1, unnest($2::int[])`,
        [userId, categoryIds],
      );
      return { user_id: userId, category_ids: categoryIds };
    });
  }

  async updateCategoryCommission(
    categoryId: number,
    update: UpdateCategoryCommissionDto,
  ) {
    if (
      update.commission_rate_pct === undefined &&
      update.base_visit_fee_pkr === undefined
    ) {
      throw new BadRequestException('At least one category price field is required.');
    }

    const result = await this.database.query<CategoryRow>(
      `UPDATE public.service_categories
       SET commission_rate_pct = COALESCE($2, commission_rate_pct),
           base_visit_fee_pkr = COALESCE($3, base_visit_fee_pkr)
       WHERE id = $1
       RETURNING id, commission_rate_pct, base_visit_fee_pkr`,
      [
        categoryId,
        update.commission_rate_pct ?? null,
        update.base_visit_fee_pkr ?? null,
      ],
    );
    const category = result.rows[0];
    if (!category) {
      throw new NotFoundException('Service category was not found.');
    }

    return {
      ...category,
      commission_rate_pct: Number(category.commission_rate_pct),
      base_visit_fee_pkr: Number(category.base_visit_fee_pkr),
    };
  }

  async getCommissionSettings() {
    const result = await this.database.query<CommissionSettingsRow>(
      `SELECT commission_block_limit_pkr,
              commission_block_limit_picked_count,
              flat_lead_fee_pkr
       FROM public.platform_commission_settings
       WHERE id = 1`,
    );
    const settings = result.rows[0];
    if (!settings) {
      throw new NotFoundException('Commission settings were not found.');
    }
    return {
      commission_block_limit_pkr:
        settings.commission_block_limit_pkr === null
          ? null
          : Number(settings.commission_block_limit_pkr),
      commission_block_limit_picked_count:
        settings.commission_block_limit_picked_count,
      flat_lead_fee_pkr: Number(settings.flat_lead_fee_pkr),
    };
  }

  async updateCommissionSettings(update: UpdateCommissionSettingsDto) {
    const hasPkrLimit = update.commission_block_limit_pkr !== undefined;
    const hasPickedLimit =
      update.commission_block_limit_picked_count !== undefined;
    const hasLeadFee = update.flat_lead_fee_pkr !== undefined;
    if (!hasPkrLimit && !hasPickedLimit && !hasLeadFee) {
      throw new BadRequestException('At least one commission setting is required.');
    }

    return this.database.transaction(async (client) => {
      const result = await client.query<CommissionSettingsRow>(
        `UPDATE public.platform_commission_settings
         SET commission_block_limit_pkr = CASE WHEN $1
               THEN $2::numeric ELSE commission_block_limit_pkr END,
             commission_block_limit_picked_count = CASE WHEN $3
               THEN $4::integer ELSE commission_block_limit_picked_count END,
             flat_lead_fee_pkr = CASE WHEN $5
               THEN $6::numeric ELSE flat_lead_fee_pkr END,
             updated_at = NOW()
         WHERE id = 1
         RETURNING commission_block_limit_pkr,
                   commission_block_limit_picked_count, flat_lead_fee_pkr`,
        [
          hasPkrLimit,
          update.commission_block_limit_pkr ?? null,
          hasPickedLimit,
          update.commission_block_limit_picked_count ?? null,
          hasLeadFee,
          update.flat_lead_fee_pkr ?? null,
        ],
      );
      const settings = result.rows[0];
      if (!settings) {
        throw new NotFoundException('Commission settings were not found.');
      }

      await client.query(
        `UPDATE public.provider_profiles AS profile
         SET is_locked = TRUE, is_online = FALSE, updated_at = NOW()
         FROM public.platform_commission_settings AS settings
         WHERE settings.id = 1
           AND (
             (
               COALESCE(
                 profile.commission_block_limit_pkr,
                 settings.commission_block_limit_pkr
               ) IS NOT NULL
               AND profile.wallet_balance_pkr >= COALESCE(
                 profile.commission_block_limit_pkr,
                 settings.commission_block_limit_pkr
               )
             )
             OR (
               COALESCE(
                 profile.commission_block_limit_picked_count,
                 settings.commission_block_limit_picked_count
               ) IS NOT NULL
               AND profile.picked_customers_count >= COALESCE(
                 profile.commission_block_limit_picked_count,
                 settings.commission_block_limit_picked_count
               )
             )
           )`,
      );

      return {
        commission_block_limit_pkr:
          settings.commission_block_limit_pkr === null
            ? null
            : Number(settings.commission_block_limit_pkr),
        commission_block_limit_picked_count:
          settings.commission_block_limit_picked_count,
        flat_lead_fee_pkr: Number(settings.flat_lead_fee_pkr),
      };
    });
  }

  async updateProviderCommissionLimits(
    userId: string,
    update: UpdateProviderCommissionLimitsDto,
  ) {
    if (
      update.commission_block_limit_pkr === undefined &&
      update.commission_block_limit_picked_count === undefined &&
      update.is_locked === undefined
    ) {
      throw new BadRequestException(
        'A commission block limit or lock status must be provided.',
      );
    }

    return this.database.transaction(async (client) => {
      const currentResult = await client.query<ProviderCommissionProfileRow>(
        `SELECT profile.wallet_balance_pkr, profile.picked_customers_count,
                profile.commission_block_limit_pkr,
                profile.commission_block_limit_picked_count,
                settings.commission_block_limit_pkr
                  AS global_commission_block_limit_pkr,
                settings.commission_block_limit_picked_count
                  AS global_commission_block_limit_picked_count,
                profile.is_locked
         FROM public.provider_profiles AS profile
         CROSS JOIN public.platform_commission_settings AS settings
         WHERE profile.user_id = $1 AND settings.id = 1
         FOR UPDATE OF profile`,
        [userId],
      );
      const current = currentResult.rows[0];
      if (!current) {
        throw new NotFoundException('Provider profile was not found.');
      }

      const balance = Number(current.wallet_balance_pkr);
      if (update.is_locked === false && balance > 0) {
        throw new ConflictException(
          'Record full commission payment before unblocking this provider.',
        );
      }

      const pkrOverride =
        update.commission_block_limit_pkr === undefined
          ? current.commission_block_limit_pkr
          : update.commission_block_limit_pkr;
      const pickedLimitOverride =
        update.commission_block_limit_picked_count === undefined
          ? current.commission_block_limit_picked_count
          : update.commission_block_limit_picked_count;
      const pickedCount =
        update.is_locked === false ? 0 : current.picked_customers_count;
      const pkrLimit =
        pkrOverride ?? current.global_commission_block_limit_pkr;
      const pickedLimit =
        pickedLimitOverride ?? current.global_commission_block_limit_picked_count;
      const thresholdReached =
        (pkrLimit !== null && balance >= Number(pkrLimit)) ||
        (pickedLimit !== null && pickedCount >= pickedLimit);
      const shouldLock = thresholdReached || update.is_locked === true;
      const shouldUnlock = update.is_locked === false && !thresholdReached;

      const result = await client.query(
        `UPDATE public.provider_profiles
         SET commission_block_limit_pkr = $2,
             commission_block_limit_picked_count = $3,
             picked_customers_count = $4,
             is_locked = CASE
               WHEN $5::boolean THEN TRUE
               WHEN $6::boolean THEN FALSE
               ELSE is_locked
             END,
             is_online = CASE
               WHEN $5::boolean OR $6::boolean THEN FALSE
               ELSE is_online
             END,
             updated_at = NOW()
         WHERE user_id = $1
         RETURNING user_id, wallet_balance_pkr, picked_customers_count,
                   commission_block_limit_pkr,
                   commission_block_limit_picked_count, is_locked, is_online`,
        [
          userId,
          pkrOverride,
          pickedLimitOverride,
          pickedCount,
          shouldLock,
          shouldUnlock,
        ],
      );
      const profile = result.rows[0];
      if (!profile) {
        throw new NotFoundException('Provider profile was not found.');
      }

      return {
        ...profile,
        wallet_balance_pkr: Number(profile.wallet_balance_pkr),
        commission_block_limit_pkr:
          profile.commission_block_limit_pkr === null
            ? null
            : Number(profile.commission_block_limit_pkr),
      };
    });
  }

  async waiveBookingCommission(bookingId: string) {
    return this.walletService.waiveBookingCommission(bookingId);
  }

  async getPendingKyc() {
    const result = await this.database.query<PendingKycRow>(
      `SELECT k.id, k.user_id, u.phone, u.full_name, profile.city,
              (SELECT string_agg(category.name_en, ', ' ORDER BY category.name_en)
               FROM public.provider_services AS service
               JOIN public.service_categories AS category
                 ON category.id = service.category_id
               WHERE service.provider_id = u.id) AS category_name,
              k.cnic_number, k.status, k.created_at
       FROM public.kyc_and_disputes AS k
       JOIN public.users AS u ON u.id = k.user_id
       JOIN public.provider_profiles AS profile ON profile.user_id = u.id
       WHERE k.record_type = 'kyc_doc' AND k.status = 'pending'
       ORDER BY k.created_at ASC, k.id ASC`,
    );
    return result.rows;
  }

  async reviewKyc(recordId: string, review: ReviewKycDto) {
    return this.database.transaction(async (client) => {
      const recordResult = await client.query<KycRecordRow>(
        `SELECT id, user_id, record_type, status
         FROM public.kyc_and_disputes
         WHERE id = $1
         FOR UPDATE`,
        [recordId],
      );
      const record = recordResult.rows[0];
      if (!record) {
        throw new NotFoundException('KYC record was not found.');
      }
      if (record.record_type !== 'kyc_doc') {
        throw new BadRequestException('Only provider KYC records can be reviewed.');
      }
      if (record.status !== 'pending') {
        throw new ConflictException('This KYC record has already been reviewed.');
      }

      const approved = review.decision === KycDecision.Approve;
      const profileResult = await client.query(
        `UPDATE public.provider_profiles
         SET is_verified = $2,
             is_online = CASE WHEN $2 THEN is_online ELSE FALSE END,
             updated_at = NOW()
         WHERE user_id = $1`,
        [record.user_id, approved],
      );
      if (profileResult.rowCount !== 1) {
        throw new NotFoundException('Provider profile was not found.');
      }

      const status = approved ? 'approved' : 'rejected';
      const reviewedResult = await client.query(
        `UPDATE public.kyc_and_disputes
         SET status = $2, admin_notes = $3
         WHERE user_id = $1 AND record_type = 'kyc_doc' AND status = 'pending'
         RETURNING id, user_id, cnic_number, status, admin_notes, created_at`,
        [record.user_id, status, review.admin_notes?.trim() ?? null],
      );

      await this.notifications.notifyUser(
        client,
        record.user_id,
        approved
          ? {
            title_en: 'Account Approved!',
            title_ur: 'اکاؤنٹ منظور ہو گیا',
            body_en: 'You can now go online and accept jobs.',
            body_ur: 'آپ کا پرووائیڈر اکاؤنٹ تصدیق ہو گیا ہے اور کام وصول کرنے کے لیے تیار ہے۔',
            type: 'KYC_APPROVED',
            event_key: `kyc-review:${record.id}:approved`,
          }
          : {
            title_en: 'KYC Review Update',
            title_ur: 'شناختی تصدیق کا فیصلہ',
            body_en: 'Your CNIC details were not approved. Review the admin notes and resubmit.',
            body_ur: 'آپ کے شناختی کارڈ کی تفصیلات منظور نہیں ہوئیں۔ ایڈمن کے نوٹس دیکھ کر دوبارہ جمع کروائیں۔',
            type: 'KYC_REJECTED',
            event_key: `kyc-review:${record.id}:rejected`,
          },
      );

      return {
        is_verified: approved,
        reviewed_records: reviewedResult.rows,
      };
    });
  }

  async getReviews(statusFilter?: string) {
    const normalizedFilter =
      statusFilter === 'active' ||
      statusFilter === 'hidden' ||
      statusFilter === 'reported'
        ? statusFilter
        : null;

    const result = await this.database.query<AdminReviewRow>(
      `SELECT r.id, r.booking_id, r.provider_id,
              COALESCE(sc.name_en, 'Service') AS category_name,
              b.city AS booking_city,
              customer.full_name AS customer_full_name,
              provider.full_name AS provider_name,
              pp.average_rating AS provider_average_rating,
              pp.total_reviews AS provider_total_reviews,
              r.rating, r.review_text, r.is_verified,
              r.moderation_status, r.moderation_reason, r.moderated_at,
              r.created_at, r.updated_at,
              COALESCE(
                (
                  SELECT json_agg(
                    json_build_object(
                      'id', a.id,
                      'previous_status', a.previous_status,
                      'new_status', a.new_status,
                      'reason', a.reason,
                      'created_at', a.created_at
                    )
                    ORDER BY a.created_at DESC
                  )
                  FROM public.provider_review_moderation_audit AS a
                  WHERE a.review_id = r.id
                ),
                '[]'::json
              ) AS audit_trail
       FROM public.provider_reviews AS r
       JOIN public.bookings AS b ON b.id = r.booking_id
       LEFT JOIN public.service_categories AS sc ON sc.id = b.category_id
       JOIN public.users AS customer ON customer.id = r.customer_id
       JOIN public.users AS provider ON provider.id = r.provider_id
       JOIN public.provider_profiles AS pp ON pp.user_id = r.provider_id
       WHERE r.deleted_at IS NULL
         AND ($1::text IS NULL OR r.moderation_status = $1::text)
       ORDER BY (r.moderation_status = 'reported') DESC, r.created_at DESC, r.id DESC
       LIMIT 150`,
      [normalizedFilter],
    );

    return result.rows.map((row) => ({
      id: row.id,
      booking_id: row.booking_id,
      provider_id: row.provider_id,
      category_name: row.category_name,
      booking_city: row.booking_city ?? null,
      customer_label: maskCustomerDisplayName(row.customer_full_name),
      provider_name: row.provider_name,
      provider_average_rating:
        Number(row.provider_total_reviews ?? 0) > 0
          ? Number(row.provider_average_rating ?? 0)
          : 0,
      provider_total_reviews: Number(row.provider_total_reviews ?? 0),
      rating: Number(row.rating),
      review_text: sanitizeReviewText(row.review_text),
      is_verified: Boolean(row.is_verified),
      moderation_status: row.moderation_status,
      moderation_reason: row.moderation_reason ?? null,
      moderated_at: row.moderated_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
      audit_trail: Array.isArray(row.audit_trail) ? row.audit_trail : [],
    }));
  }

  async moderateReview(
    reviewId: string,
    adminUserId: string,
    moderation: ModerateReviewDto,
  ) {
    return this.database.transaction(async (client) => {
      const existingResult = await client.query<ReviewModerationLockRow>(
        `SELECT id, provider_id, rating, moderation_status
         FROM public.provider_reviews
         WHERE id = $1::uuid AND deleted_at IS NULL
         FOR UPDATE`,
        [reviewId],
      );
      const existing = existingResult.rows[0];
      if (!existing) {
        throw new NotFoundException('Review was not found.');
      }

      const reason = moderation.reason?.trim() || null;
      await client.query(
        `INSERT INTO public.provider_review_moderation_audit (
           review_id, admin_user_id, previous_status, new_status, reason
         )
         VALUES ($1::uuid, $2::uuid, $3::text, $4::text, $5::text)`,
        [reviewId, adminUserId, existing.moderation_status, moderation.status, reason],
      );

      // Update moderation metadata only; never alter the customer's star score
      await client.query(
        `UPDATE public.provider_reviews
         SET moderation_status = $2::text,
             moderation_reason = $3::text,
             moderated_by = $4::uuid,
             moderated_at = NOW(),
             updated_at = NOW()
         WHERE id = $1::uuid`,
        [reviewId, moderation.status, reason, adminUserId],
      );

      const providerRating = await recalculateProviderRating(
        client,
        existing.provider_id,
      );

      return {
        review_id: reviewId,
        rating: Number(existing.rating),
        moderation_status: moderation.status,
        moderation_reason: reason,
        provider_rating: providerRating,
      };
    });
  }
}
