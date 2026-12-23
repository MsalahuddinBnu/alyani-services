import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import { AuthRole } from '../auth/auth.types.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { validateAndFormatBookingDetails } from './booking-details.validator.js';
import { AllowedBookingStatus } from './bookings.types.js';
import type { CreateBidDto } from './dto/create-bid.dto.js';
import type { CreateBookingDto } from './dto/create-booking.dto.js';
import type { ProviderQuoteDto } from './dto/provider-quote.dto.js';

type PricingMode = 'fixed_visit' | 'bidding';

interface CategoryPricingRow extends QueryResultRow {
  id: number;
  slug?: string;
  name_en: string;
  name_ur: string;
  pricing_mode: PricingMode;
  base_visit_fee_pkr: string;
}

interface CreatedBookingRow extends QueryResultRow {
  id: string;
  pricing_mode: PricingMode;
  status: string;
  offered_price_pkr: string;
  agreed_price_pkr: string | null;
  city?: string | null;
  delivery_mode?: string;
  target_provider_id?: string | null;
  booking_details?: Record<string, unknown>;
  created_at: Date;
}

interface BookingWorkflowRow extends QueryResultRow {
  id: string;
  customer_id: string;
  provider_id: string | null;
  target_provider_id?: string | null;
  delivery_mode?: string | null;
  broadcasted_at?: Date | null;
  expires_at?: Date | null;
  city?: string | null;
  address_text?: string | null;
  category_id: number;
  pricing_mode: PricingMode;
  status: string;
  offered_price_pkr: string;
  agreed_price_pkr: string | null;
  quoted_price_pkr: string | null;
  quote_approved: boolean;
}

interface EligibleProviderRow extends QueryResultRow {
  user_id: string;
}

interface BookingRequestStatusRow extends QueryResultRow {
  provider_id: string;
  request_type: string;
  status: string;
}

interface AvailableBookingRow extends QueryResultRow {
  id: string;
  category_id: number;
  category_slug: string;
  category_name: string;
  pricing_mode: PricingMode;
  status: string;
  city: string | null;
  delivery_mode: string | null;
  is_direct_request: boolean;
  booking_details: Record<string, unknown> | null;
  photo_urls?: string[];
  address_text: string;
  description: string;
  offered_price_pkr: string;
  lat: number | null;
  lng: number | null;
  distance_km: number | null;
  created_at: Date;
}

interface MobileBookingRow extends QueryResultRow {
  id: string;
  customer_id: string;
  provider_id: string | null;
  target_provider_id: string | null;
  delivery_mode: string | null;
  city: string | null;
  booking_details: Record<string, unknown> | null;
  photo_urls?: string[];
  category_id: number;
  category_name: string;
  pricing_mode: PricingMode;
  status: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  provider_lat: number | null;
  provider_lng: number | null;
  address_text: string;
  description: string;
  offered_price_pkr: string;
  agreed_price_pkr: string | null;
  quoted_price_pkr: string | null;
  work_notes: string | null;
  quote_approved: boolean;
  expires_at?: Date | null;
  created_at: Date;
  customer_name: string;
  customer_phone: string;
  provider_name: string | null;
  provider_phone: string | null;
  provider_is_verified: boolean | null;
  provider_average_rating?: string | number | null;
  provider_total_reviews?: number | null;
  review_id?: string | null;
  review_rating?: number | null;
  review_text?: string | null;
  review_moderation_status?: string | null;
  review_created_at?: Date | null;
  review_updated_at?: Date | null;
}

interface AcceptedBidRow extends QueryResultRow {
  id: string;
  provider_id: string;
  offered_price_pkr: string;
}

interface BookingBidListRow extends QueryResultRow {
  id: string;
  booking_id: string;
  provider_id: string;
  provider_name: string;
  provider_is_verified: boolean;
  offered_price_pkr: string;
  eta_minutes: number;
  note: string | null;
  status: string;
  created_at: Date;
}

interface CountRow extends QueryResultRow {
  count: number;
}

@Injectable()
export class BookingsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly notifications: NotificationsService,
    private readonly walletService: WalletService,
  ) {}

  async create(user: AuthenticatedUser, request: CreateBookingDto) {
    this.assertRole(user, AuthRole.Customer);
    const categoryResult = await this.database.query<CategoryPricingRow>(
      `SELECT id, slug, name_en, name_ur, pricing_mode, base_visit_fee_pkr
       FROM public.service_categories
       WHERE id = $1::int AND is_active = TRUE`,
      [request.category_id],
    );
    const category = categoryResult.rows[0];
    if (!category) {
      throw new NotFoundException('Active service category was not found.');
    }

    let sanitizedDetails: Record<string, string | number> = {};
    let formattedSummary = '';
    if (request.booking_details) {
      const validated = validateAndFormatBookingDetails(
        category.slug ?? '',
        request.booking_details,
      );
      sanitizedDetails = validated.sanitizedDetails;
      formattedSummary = validated.summaryDescription;
    }

    const descriptionText =
      request.description?.trim() || formattedSummary;
    if (!descriptionText) {
      throw new BadRequestException('Job details or description are required.');
    }

    const rawAddress = request.address_text.trim();
    const city = request.city?.trim() || null;
    const addressText =
      city && !rawAddress.toLowerCase().includes(city.toLowerCase())
        ? `${rawAddress}, ${city}`
        : rawAddress;
    const hasCoordinates = request.lat != null && request.lng != null;
    const deliveryMode: 'direct' | 'broadcast' =
      request.target_provider_id || request.delivery_mode === 'direct'
        ? 'direct'
        : 'broadcast';
    const targetProviderId = request.target_provider_id ?? null;

    if (targetProviderId) {
      await this.assertTargetProviderEligible(
        { query: this.database.query.bind(this.database) } as PoolClient,
        targetProviderId,
        category.id,
        hasCoordinates ? (request.lat as number) : null,
        hasCoordinates ? (request.lng as number) : null,
        city,
        addressText,
      );
    }

    const status = category.pricing_mode === 'bidding' ? 'bidding' : 'searching';
    const result = await this.database.query<CreatedBookingRow>(
      `INSERT INTO public.bookings (
         customer_id, category_id, pricing_mode, status, pickup_location,
         address_text, description, offered_price_pkr, agreed_price_pkr,
         city, target_provider_id, delivery_mode, broadcasted_at, expires_at,
         booking_details, photo_urls
       )
       VALUES (
         $1::uuid, $2::int, $3::text, $4::text,
         CASE
           WHEN $5::double precision IS NOT NULL
             AND $6::double precision IS NOT NULL
           THEN ST_SetSRID(
             ST_MakePoint($6::double precision, $5::double precision),
             4326
           )::geography
           ELSE NULL
         END,
         $7::text, $8::text, $9::numeric, NULL,
         $10::text, $11::uuid, $12::text,
         CASE WHEN $12::text = 'broadcast' THEN NOW() ELSE NULL END,
         NOW() + INTERVAL '60 minutes',
         $13::jsonb, $14::text[]
       )
       RETURNING id, pricing_mode, status, offered_price_pkr,
                 agreed_price_pkr, city, delivery_mode, target_provider_id,
                 booking_details, created_at, expires_at, photo_urls`,
      [
        user.id,
        category.id,
        category.pricing_mode,
        status,
        hasCoordinates ? request.lat : null,
        hasCoordinates ? request.lng : null,
        addressText,
        descriptionText,
        request.offered_price_pkr,
        city,
        targetProviderId,
        deliveryMode,
        JSON.stringify(sanitizedDetails),
        request.photo_urls ?? [],
      ],
    );
    const booking = result.rows[0];
    if (!booking) {
      throw new Error('Booking insert returned no row.');
    }

    const areaCity = this.maskAddressToAreaCity(addressText);
    const categoryLabelEn = category.name_en ?? 'Service';
    const categoryLabelUr = category.name_ur ?? 'سروس';

    if (targetProviderId) {
      try {
        await this.database.query(
          `INSERT INTO public.booking_provider_requests (
             booking_id, provider_id, request_type, status
           )
           VALUES ($1::uuid, $2::uuid, 'direct', 'pending')
           ON CONFLICT (booking_id, provider_id) DO NOTHING`,
          [booking.id, targetProviderId],
        );
        await this.notifications.notifyUser(
          { query: this.database.query.bind(this.database) } as PoolClient,
          targetProviderId,
          {
            title_en: 'Direct Service Request',
            title_ur: 'براہِ راست سروس کی درخواست',
            body_en: `${categoryLabelEn} in ${areaCity} · PKR ${Number(booking.offered_price_pkr)}`,
            body_ur: `${areaCity} میں ${categoryLabelUr} · PKR ${Number(booking.offered_price_pkr)}`,
            event_key: `direct-request:${booking.id}:${targetProviderId}`,
            booking_id: booking.id,
          },
        );
      } catch {
        // Non-fatal
      }
    } else if (deliveryMode === 'broadcast') {
      // Event A: Notify all eligible online, verified, unlocked providers in exact category & area/city
      try {
        const eligibleProviders = await this.database.query<EligibleProviderRow>(
          `SELECT DISTINCT pp.user_id
           FROM public.provider_profiles AS pp
           JOIN public.users AS u ON u.id = pp.user_id
           JOIN public.provider_services AS ps
             ON ps.provider_id = pp.user_id AND ps.category_id = $1::int
           WHERE pp.is_online = TRUE
             AND pp.is_verified = TRUE
             AND pp.is_locked = FALSE
             AND u.is_active = TRUE
             AND (
               (
                 $2::double precision IS NOT NULL
                 AND $3::double precision IS NOT NULL
                 AND pp.current_location IS NOT NULL
                 AND ST_DWithin(
                   pp.current_location,
                   ST_SetSRID(
                     ST_MakePoint($3::double precision, $2::double precision),
                     4326
                   )::geography,
                   10000
                 )
               )
               OR (
                 pp.city IS NOT NULL
                 AND TRIM(pp.city) <> ''
                 AND (
                   ($5::text IS NOT NULL AND LOWER(TRIM(pp.city)) = LOWER(TRIM($5::text)))
                   OR $4::text ILIKE '%' || TRIM(pp.city) || '%'
                 )
               )
             )`,
          [
            category.id,
            hasCoordinates ? request.lat : null,
            hasCoordinates ? request.lng : null,
            addressText,
            city,
          ],
        );
        for (const providerRow of eligibleProviders?.rows ?? []) {
          await this.database.query(
            `INSERT INTO public.booking_provider_requests (
               booking_id, provider_id, request_type, status
             )
             VALUES ($1::uuid, $2::uuid, 'broadcast', 'pending')
             ON CONFLICT (booking_id, provider_id) DO NOTHING`,
            [booking.id, providerRow.user_id],
          );
          await this.notifications.notifyUser(
            { query: this.database.query.bind(this.database) } as PoolClient,
            providerRow.user_id,
            {
              title_en: 'New Service Request Available',
              title_ur: 'نئی سروس کی درخواست دستیاب ہے',
              body_en: `${categoryLabelEn} in ${areaCity} · PKR ${Number(booking.offered_price_pkr)}`,
              body_ur: `${areaCity} میں ${categoryLabelUr} · PKR ${Number(booking.offered_price_pkr)}`,
              event_key: `broadcast:${booking.id}:${providerRow.user_id}`,
              booking_id: booking.id,
            },
          );
        }
      } catch {
        // Non-fatal: booking creation succeeds even if notification fan-out fails
      }
    }

    return {
      ...booking,
      offered_price_pkr: Number(booking.offered_price_pkr),
      photo_urls: Array.isArray(booking.photo_urls) ? booking.photo_urls : [],
      agreed_price_pkr: null,
      base_visit_fee_pkr: Number(category.base_visit_fee_pkr),
    };
  }

  async requestProvider(
    user: AuthenticatedUser,
    bookingId: string,
    providerId: string,
  ) {
    this.assertRole(user, AuthRole.Customer);

    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      if (booking.customer_id !== user.id) {
        throw new ForbiddenException(
          'You cannot request a provider for another customer’s booking.',
        );
      }
      if (
        !['searching', 'bidding', 'expired'].includes(booking.status) ||
        booking.provider_id !== null
      ) {
        throw new ConflictException('This booking is no longer open.');
      }

      const locResult = await client.query<{
        lat: number | null;
        lng: number | null;
        category_name_en: string;
        category_name_ur: string;
      }>(
        `SELECT ST_Y(b.pickup_location::geometry) AS lat,
                ST_X(b.pickup_location::geometry) AS lng,
                sc.name_en AS category_name_en,
                sc.name_ur AS category_name_ur
         FROM public.bookings AS b
         JOIN public.service_categories AS sc ON sc.id = b.category_id
         WHERE b.id = $1::uuid`,
        [booking.id],
      );
      const loc = locResult.rows[0];

      await this.assertTargetProviderEligible(
        client,
        providerId,
        booking.category_id,
        loc?.lat ?? null,
        loc?.lng ?? null,
        booking.city ?? null,
        booking.address_text ?? '',
      );

      const existingRequest = await client.query<BookingRequestStatusRow>(
        `SELECT provider_id, request_type, status
         FROM public.booking_provider_requests
         WHERE booking_id = $1::uuid AND provider_id = $2::uuid`,
        [booking.id, providerId],
      );
      if (
        existingRequest.rows[0] &&
        existingRequest.rows[0].request_type === 'direct' &&
        existingRequest.rows[0].status === 'pending' &&
        booking.target_provider_id === providerId
      ) {
        return {
          booking_id: booking.id,
          provider_id: providerId,
          status: 'pending',
          already_requested: true,
        };
      }

      await client.query(
        `UPDATE public.bookings
         SET target_provider_id = $2::uuid,
             delivery_mode = 'direct'
         WHERE id = $1::uuid`,
        [booking.id, providerId],
      );

      await client.query(
        `INSERT INTO public.booking_provider_requests (
           booking_id, provider_id, request_type, status
         )
         VALUES ($1::uuid, $2::uuid, 'direct', 'pending')
         ON CONFLICT (booking_id, provider_id) DO UPDATE
           SET request_type = 'direct',
               status = 'pending'`,
        [booking.id, providerId],
      );

      const areaCity = this.maskAddressToAreaCity(booking.address_text ?? '');
      const catEn = loc?.category_name_en ?? 'Service';
      const catUr = loc?.category_name_ur ?? 'سروس';
      await this.notifications.notifyUser(client, providerId, {
        title_en: 'Direct Service Request',
        title_ur: 'براہِ راست سروس کی درخواست',
        body_en: `${catEn} in ${areaCity} · PKR ${Number(booking.offered_price_pkr)}`,
        body_ur: `${areaCity} میں ${catUr} · PKR ${Number(booking.offered_price_pkr)}`,
        event_key: `direct-request:${booking.id}:${providerId}`,
        booking_id: booking.id,
      });

      return {
        booking_id: booking.id,
        provider_id: providerId,
        status: 'pending',
        already_requested: false,
      };
    });
  }

  async broadcastBooking(user: AuthenticatedUser, bookingId: string) {
    this.assertRole(user, AuthRole.Customer);

    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      if (booking.customer_id !== user.id) {
        throw new ForbiddenException(
          'You cannot broadcast another customer’s booking.',
        );
      }
      if (
        !['searching', 'bidding', 'expired'].includes(booking.status) ||
        booking.provider_id !== null
      ) {
        throw new ConflictException('This booking is no longer open.');
      }

      const isRetry =
        booking.status === 'expired' || Boolean(booking.broadcasted_at);

      const metaResult = await client.query<{
        lat: number | null;
        lng: number | null;
        category_name_en: string;
        category_name_ur: string;
      }>(
        `SELECT ST_Y(b.pickup_location::geometry) AS lat,
                ST_X(b.pickup_location::geometry) AS lng,
                sc.name_en AS category_name_en,
                sc.name_ur AS category_name_ur
         FROM public.bookings AS b
         JOIN public.service_categories AS sc ON sc.id = b.category_id
         WHERE b.id = $1::uuid`,
        [booking.id],
      );
      const meta = metaResult.rows[0];

      await client.query(
        `UPDATE public.bookings
         SET status = CASE
               WHEN pricing_mode = 'bidding' THEN 'bidding'
               ELSE 'searching'
             END,
             target_provider_id = NULL,
             delivery_mode = 'broadcast',
             broadcasted_at = NOW(),
             expires_at = NOW() + INTERVAL '60 minutes'
         WHERE id = $1::uuid`,
        [booking.id],
      );

      if (isRetry) {
        await client.query(
          `DELETE FROM public.booking_provider_requests
           WHERE booking_id = $1::uuid
             AND status <> 'declined'`,
          [booking.id],
        );
      }

      const eligibleProviders = await client.query<EligibleProviderRow>(
        `SELECT DISTINCT pp.user_id
         FROM public.provider_profiles AS pp
         JOIN public.users AS u ON u.id = pp.user_id
         JOIN public.provider_services AS ps
           ON ps.provider_id = pp.user_id AND ps.category_id = $1::int
         JOIN public.service_categories AS sc
           ON sc.id = ps.category_id AND sc.is_active = TRUE
         WHERE pp.is_online = TRUE
           AND pp.is_verified = TRUE
           AND pp.is_locked = FALSE
           AND u.is_active = TRUE
           AND (
             (
               $2::double precision IS NOT NULL
               AND $3::double precision IS NOT NULL
               AND pp.current_location IS NOT NULL
               AND ST_DWithin(
                 pp.current_location,
                 ST_SetSRID(
                   ST_MakePoint($3::double precision, $2::double precision),
                   4326
                 )::geography,
                 10000
               )
             )
             OR (
               pp.city IS NOT NULL
               AND TRIM(pp.city) <> ''
               AND (
                 ($5::text IS NOT NULL AND LOWER(TRIM(pp.city)) = LOWER(TRIM($5::text)))
                 OR $4::text ILIKE '%' || TRIM(pp.city) || '%'
               )
             )
           )`,
        [
          booking.category_id,
          meta?.lat ?? null,
          meta?.lng ?? null,
          booking.address_text ?? '',
          booking.city ?? null,
        ],
      );

      const areaCity = this.maskAddressToAreaCity(booking.address_text ?? '');
      const catEn = meta?.category_name_en ?? 'Service';
      const catUr = meta?.category_name_ur ?? 'سروس';
      let notifiedCount = 0;

      const retrySuffix = isRetry ? `:${Date.now()}` : '';
      for (const providerRow of eligibleProviders.rows) {
        const insertedReq = await client.query<{ provider_id: string }>(
          `INSERT INTO public.booking_provider_requests (
             booking_id, provider_id, request_type, status
           )
           VALUES ($1::uuid, $2::uuid, 'broadcast', 'pending')
           ON CONFLICT (booking_id, provider_id) DO NOTHING
           RETURNING provider_id`,
          [booking.id, providerRow.user_id],
        );
        if (insertedReq.rows[0]) {
          notifiedCount += 1;
          await this.notifications.notifyUser(client, providerRow.user_id, {
            title_en: 'New Service Request Available',
            title_ur: 'نئی سروس کی درخواست دستیاب ہے',
            body_en: `${catEn} in ${areaCity} · PKR ${Number(booking.offered_price_pkr)}`,
            body_ur: `${areaCity} میں ${catUr} · PKR ${Number(booking.offered_price_pkr)}`,
            event_key: `broadcast:${booking.id}:${providerRow.user_id}${retrySuffix}`,
            booking_id: booking.id,
          });
        }
      }

      return {
        booking_id: booking.id,
        delivery_mode: 'broadcast',
        notified_count: notifiedCount,
      };
    });
  }

  async findAvailable(user: AuthenticatedUser) {
    this.assertRole(user, AuthRole.Provider);
    const eligible = await this.database.query<EligibleProviderRow>(
      `SELECT pp.user_id
       FROM public.provider_profiles AS pp
       JOIN public.users AS u ON u.id = pp.user_id
       WHERE pp.user_id = $1::uuid
         AND pp.is_online = TRUE
         AND pp.is_verified = TRUE
         AND pp.is_locked = FALSE
         AND u.is_active = TRUE
         AND (
           pp.current_location IS NOT NULL
           OR (pp.city IS NOT NULL AND TRIM(pp.city) <> '')
         )`,
      [user.id],
    );
    if (!eligible.rows[0]) {
      throw new ForbiddenException(
        'Provider must be online, verified, unlocked, and have a location or city.',
      );
    }

    const result = await this.database.query<AvailableBookingRow>(
      `WITH expired_cleanup AS (
         UPDATE public.bookings
         SET status = 'expired'
         WHERE status IN ('searching', 'bidding')
           AND provider_id IS NULL
           AND COALESCE(
             expires_at,
             COALESCE(broadcasted_at, created_at) + INTERVAL '60 minutes'
           ) <= NOW()
       )
       SELECT b.id, b.category_id, category.slug AS category_slug,
              category.name_en AS category_name, b.pricing_mode, b.status,
              b.city, b.delivery_mode,
              (b.target_provider_id = $1::uuid) AS is_direct_request,
              b.booking_details,
              COALESCE(b.photo_urls, '{}'::text[]) AS photo_urls,
              b.address_text, b.description, b.offered_price_pkr,
              ST_Y(b.pickup_location::geometry) AS lat,
              ST_X(b.pickup_location::geometry) AS lng,
              CASE
                WHEN pp.current_location IS NOT NULL
                  AND b.pickup_location IS NOT NULL
                THEN ST_Distance(pp.current_location, b.pickup_location) / 1000
                ELSE NULL
              END AS distance_km,
              b.created_at
       FROM public.bookings AS b
       JOIN public.provider_profiles AS pp ON pp.user_id = $1::uuid
       JOIN public.users AS u ON u.id = pp.user_id
       JOIN public.provider_services AS ps
         ON ps.provider_id = pp.user_id AND ps.category_id = b.category_id
       JOIN public.service_categories AS category
         ON category.id = b.category_id AND category.is_active = TRUE
       WHERE b.status IN ('searching', 'bidding')
         AND b.provider_id IS NULL
         AND COALESCE(
           b.expires_at,
           COALESCE(b.broadcasted_at, b.created_at) + INTERVAL '60 minutes'
         ) > NOW()
         AND pp.is_online = TRUE
         AND pp.is_verified = TRUE
         AND pp.is_locked = FALSE
         AND u.is_active = TRUE
         AND NOT EXISTS (
           SELECT 1
           FROM public.booking_provider_requests AS r_closed
           WHERE r_closed.booking_id = b.id
             AND r_closed.provider_id = $1::uuid
             AND r_closed.status IN ('declined', 'closed')
         )
         AND (
           b.delivery_mode = 'broadcast'
           OR b.target_provider_id = $1::uuid
           OR EXISTS (
             SELECT 1
             FROM public.booking_provider_requests AS r
             WHERE r.booking_id = b.id
               AND r.provider_id = $1::uuid
               AND r.status = 'pending'
           )
         )
         AND (
           (
             pp.current_location IS NOT NULL
             AND b.pickup_location IS NOT NULL
             AND ST_DWithin(pp.current_location, b.pickup_location, 10000)
           )
           OR (
             pp.city IS NOT NULL
             AND TRIM(pp.city) <> ''
             AND (
               (b.city IS NOT NULL AND LOWER(TRIM(pp.city)) = LOWER(TRIM(b.city)))
               OR b.address_text ILIKE '%' || TRIM(pp.city) || '%'
             )
           )
         )
       ORDER BY COALESCE(b.broadcasted_at, b.created_at) DESC,
                b.created_at DESC,
                (b.target_provider_id = $1::uuid) DESC,
                distance_km ASC NULLS LAST`,
      [user.id],
    );

    return result.rows.map((booking) => ({
      ...booking,
      // Anti-bypass: hide exact street address and GPS coordinates until accepted
      address_text: this.maskAddressToAreaCity(booking.address_text),
      offered_price_pkr: Number(booking.offered_price_pkr),
      photo_urls: Array.isArray(booking.photo_urls) ? booking.photo_urls : [],
      lat: null,
      lng: null,
      distance_km:
        booking.distance_km === null ? null : Number(booking.distance_km),
    }));
  }

  async findMine(user: AuthenticatedUser) {
    if (user.role !== AuthRole.Customer && user.role !== AuthRole.Provider) {
      throw new ForbiddenException(
        'Only customers and providers can view their bookings.',
      );
    }

    const result = await this.database.query<MobileBookingRow>(
      `WITH expired_cleanup AS (
         UPDATE public.bookings
         SET status = 'expired'
         WHERE status IN ('searching', 'bidding')
           AND provider_id IS NULL
           AND COALESCE(
             expires_at,
             COALESCE(broadcasted_at, created_at) + INTERVAL '60 minutes'
           ) <= NOW()
       )
       SELECT b.id, b.customer_id, b.provider_id, b.target_provider_id,
              b.delivery_mode, b.city, b.booking_details,
              COALESCE(b.photo_urls, '{}'::text[]) AS photo_urls,
              b.category_id,
              category.name_en AS category_name, b.pricing_mode, b.status,
              ST_Y(b.pickup_location::geometry) AS pickup_lat,
              ST_X(b.pickup_location::geometry) AS pickup_lng,
              ST_Y(profile.current_location::geometry) AS provider_lat,
              ST_X(profile.current_location::geometry) AS provider_lng,
              b.address_text, b.description, b.offered_price_pkr,
              b.agreed_price_pkr, b.quoted_price_pkr, b.work_notes,
              b.quote_approved, b.expires_at, b.created_at,
              customer.full_name AS customer_name,
              customer.phone AS customer_phone,
              provider.full_name AS provider_name,
              provider.phone AS provider_phone,
              profile.is_verified AS provider_is_verified,
              profile.average_rating AS provider_average_rating,
              profile.total_reviews AS provider_total_reviews,
              rev.id AS review_id,
              rev.rating AS review_rating,
              rev.review_text AS review_text,
              rev.moderation_status AS review_moderation_status,
              rev.created_at AS review_created_at,
              rev.updated_at AS review_updated_at
       FROM public.bookings AS b
       JOIN public.service_categories AS category
         ON category.id = b.category_id
       JOIN public.users AS customer ON customer.id = b.customer_id
       LEFT JOIN public.users AS provider ON provider.id = b.provider_id
       LEFT JOIN public.provider_profiles AS profile
         ON profile.user_id = b.provider_id
       LEFT JOIN public.provider_reviews AS rev
         ON rev.booking_id = b.id AND rev.deleted_at IS NULL
       WHERE b.customer_id = $1::uuid OR b.provider_id = $1::uuid
       ORDER BY b.created_at DESC
       LIMIT 50`,
      [user.id],
    );

    return result.rows.map((booking) => this.toMobileBooking(booking, user.role));
  }

  async acceptFixedVisit(
    user: AuthenticatedUser,
    bookingId: string,
    counterOfferPkr?: number,
  ) {
    this.assertRole(user, AuthRole.Provider);

    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      if (
        booking.pricing_mode !== 'fixed_visit' ||
        booking.status !== 'searching' ||
        booking.provider_id !== null
      ) {
        throw new ConflictException('This fixed-visit booking is no longer open.');
      }
      if (
        booking.expires_at &&
        new Date(booking.expires_at).getTime() <= Date.now()
      ) {
        await client.query(
          `UPDATE public.bookings SET status = 'expired' WHERE id = $1::uuid`,
          [booking.id],
        );
        throw new ConflictException(
          'This booking request expired after 60 minutes.',
        );
      }
      if (
        booking.target_provider_id &&
        booking.target_provider_id !== user.id &&
        booking.delivery_mode === 'direct'
      ) {
        throw new ForbiddenException(
          'This booking was requested directly from another provider.',
        );
      }

      await this.assertProviderEligible(
        client,
        user.id,
        booking.category_id,
        booking.id,
      );
      const hasCounterOffer =
        typeof counterOfferPkr === 'number' &&
        Number.isFinite(counterOfferPkr) &&
        counterOfferPkr >= 0;
      const result = await client.query(
        `UPDATE public.bookings
         SET provider_id = $2::uuid,
             status = 'accepted',
             quoted_price_pkr = CASE WHEN $3::numeric IS NOT NULL THEN $3::numeric ELSE quoted_price_pkr END,
             quote_approved = CASE WHEN $3::numeric IS NOT NULL THEN FALSE ELSE quote_approved END
         WHERE id = $1::uuid
           AND provider_id IS NULL
           AND status = 'searching'
         RETURNING id, provider_id, status, agreed_price_pkr, quoted_price_pkr`,
        [booking.id, user.id, hasCounterOffer ? counterOfferPkr : null],
      );
      const accepted = result.rows[0];
      if (!accepted) {
        throw new ConflictException('This fixed-visit booking is no longer open.');
      }
      await this.walletService.recordAcceptedBooking(client, {
        id: booking.id,
        provider_id: user.id,
        category_id: booking.category_id,
        offered_amount_pkr: Number(booking.offered_price_pkr),
      });
      await this.notifications.notifyUser(client, booking.customer_id, {
        title_en: 'Provider accepted your booking',
        title_ur: 'پرووائیڈر نے آپ کی بکنگ قبول کر لی',
        body_en: 'A provider has accepted your service booking.',
        body_ur: 'ایک پرووائیڈر نے آپ کی سروس بکنگ قبول کر لی ہے۔',
        event_key: `booking-accepted:${booking.id}`,
        booking_id: booking.id,
      });
      await this.closePendingProviderRequests(client, booking.id, user.id);
      return accepted;
    });
  }

  async quote(
    user: AuthenticatedUser,
    bookingId: string,
    quote: ProviderQuoteDto,
  ) {
    this.assertRole(user, AuthRole.Provider);

    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      this.assertAssignedProvider(booking, user);
      if (
        booking.pricing_mode !== 'fixed_visit' ||
        !['accepted', 'arrived'].includes(booking.status)
      ) {
        throw new ConflictException(
          'A quote can only be submitted for an accepted fixed-visit booking.',
        );
      }

      const result = await client.query(
        `UPDATE public.bookings
         SET quoted_price_pkr = $2::numeric,
             work_notes = $3::text,
             quote_approved = FALSE
         WHERE id = $1::uuid
         RETURNING id, quoted_price_pkr, work_notes, quote_approved`,
        [booking.id, quote.quoted_price_pkr, quote.work_notes?.trim() ?? null],
      );
      const savedQuote = result.rows[0];
      if (!savedQuote) {
        throw new Error('Provider quote update returned no row.');
      }
      await this.notifications.notifyUser(client, booking.customer_id, {
        title_en: 'New provider quote',
        title_ur: 'پرووائیڈر کی نئی قیمت',
        body_en: 'A provider sent a price quote for your booking.',
        body_ur: 'پرووائیڈر نے آپ کی بکنگ کے لیے قیمت بھیجی ہے۔',
        type: 'COUNTER_OFFER',
        event_key: `booking-quote:${booking.id}:${savedQuote.quoted_price_pkr}`,
        booking_id: booking.id,
      });
      return {
        ...savedQuote,
        quoted_price_pkr: Number(savedQuote.quoted_price_pkr),
      };
    });
  }

  async approveQuote(user: AuthenticatedUser, bookingId: string) {
    this.assertRole(user, AuthRole.Customer);

    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      if (booking.customer_id !== user.id) {
        throw new ForbiddenException('You cannot approve another customer’s quote.');
      }
      if (
        booking.pricing_mode !== 'fixed_visit' ||
        !['accepted', 'arrived'].includes(booking.status) ||
        booking.quoted_price_pkr === null ||
        booking.quote_approved
      ) {
        throw new ConflictException('There is no pending provider quote to approve.');
      }

      const result = await client.query(
        `UPDATE public.bookings
         SET agreed_price_pkr = quoted_price_pkr,
             quote_approved = TRUE,
             status = 'in_progress'
         WHERE id = $1::uuid
         RETURNING id, agreed_price_pkr, quote_approved, status`,
        [booking.id],
      );
      const approvedQuote = result.rows[0];
      if (!approvedQuote) {
        throw new Error('Quote approval returned no row.');
      }
      return {
        ...approvedQuote,
        agreed_price_pkr: Number(approvedQuote.agreed_price_pkr),
      };
    });
  }

  async listBids(user: AuthenticatedUser, bookingId: string) {
    if (user.role !== AuthRole.Customer && user.role !== AuthRole.Provider) {
      throw new ForbiddenException('Only customers and providers can view bids.');
    }

    const bookingResult = await this.database.query<BookingWorkflowRow>(
      `SELECT id, customer_id, provider_id, category_id, pricing_mode,
              offered_price_pkr, status, agreed_price_pkr, quoted_price_pkr,
              quote_approved
       FROM public.bookings
       WHERE id = $1::uuid`,
      [bookingId],
    );
    const booking = bookingResult.rows[0];
    if (!booking) {
      throw new NotFoundException('Booking was not found.');
    }
    if (user.role === AuthRole.Customer && booking.customer_id !== user.id) {
      throw new ForbiddenException('You cannot view bids for another customer.');
    }

    const result = await this.database.query<BookingBidListRow>(
      `SELECT bb.id, bb.booking_id, bb.provider_id,
              u.full_name AS provider_name,
              pp.is_verified AS provider_is_verified,
              bb.offered_price_pkr, bb.eta_minutes, bb.note, bb.status,
              bb.created_at
       FROM public.booking_bids AS bb
       JOIN public.users AS u ON u.id = bb.provider_id
       JOIN public.provider_profiles AS pp ON pp.user_id = bb.provider_id
       WHERE bb.booking_id = $1::uuid
         AND ($2::text = 'customer' OR bb.provider_id = $3::uuid)
       ORDER BY bb.created_at DESC`,
      [bookingId, user.role, user.id],
    );

    return result.rows.map((row) => ({
      ...row,
      offered_price_pkr: Number(row.offered_price_pkr),
    }));
  }

  async createBid(user: AuthenticatedUser, bookingId: string, bid: CreateBidDto) {
    this.assertRole(user, AuthRole.Provider);

    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      if (booking.pricing_mode !== 'bidding' || booking.status !== 'bidding') {
        throw new ConflictException('This bidding booking is no longer open.');
      }
      if (
        booking.expires_at &&
        new Date(booking.expires_at).getTime() <= Date.now()
      ) {
        await client.query(
          `UPDATE public.bookings SET status = 'expired' WHERE id = $1::uuid`,
          [booking.id],
        );
        throw new ConflictException(
          'This booking request expired after 60 minutes.',
        );
      }

      await this.assertProviderEligible(
        client,
        user.id,
        booking.category_id,
        booking.id,
      );
      const result = await client.query(
        `INSERT INTO public.booking_bids (
           booking_id, provider_id, offered_price_pkr, eta_minutes, note
         )
         VALUES ($1::uuid, $2::uuid, $3::numeric, $4::int, $5::text)
         RETURNING id, booking_id, provider_id, offered_price_pkr,
                   eta_minutes, note, status, created_at`,
        [
          booking.id,
          user.id,
          bid.offered_price_pkr,
          bid.eta_minutes,
          bid.note?.trim() ?? null,
        ],
      );
      const createdBid = result.rows[0];
      if (!createdBid) {
        throw new Error('Bid insert returned no row.');
      }
      await this.notifications.notifyUser(client, booking.customer_id, {
        title_en: 'New Counter-Offer Received',
        title_ur: 'نئی قیمت کی پیشکش موصول ہوئی',
        body_en: `A provider offered PKR ${Number(createdBid.offered_price_pkr)} for your booking.`,
        body_ur: `ایک پرووائیڈر نے آپ کی بکنگ کے لیے PKR ${Number(createdBid.offered_price_pkr)} کی پیشکش کی ہے۔`,
        event_key: `new-bid:${createdBid.id}`,
        booking_id: booking.id,
      });
      return {
        ...createdBid,
        offered_price_pkr: Number(createdBid.offered_price_pkr),
      };
    });
  }

  async acceptBid(user: AuthenticatedUser, bookingId: string, bidId: string) {
    this.assertRole(user, AuthRole.Customer);

    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      if (booking.customer_id !== user.id) {
        throw new ForbiddenException(
          'You cannot accept a bid for another customer.',
        );
      }
      if (booking.pricing_mode !== 'bidding' || booking.status !== 'bidding') {
        throw new ConflictException('This bidding booking is no longer open.');
      }
      if (
        booking.expires_at &&
        new Date(booking.expires_at).getTime() <= Date.now()
      ) {
        await client.query(
          `UPDATE public.bookings SET status = 'expired' WHERE id = $1::uuid`,
          [booking.id],
        );
        throw new ConflictException(
          'This booking request expired after 60 minutes.',
        );
      }

      const bidResult = await client.query<AcceptedBidRow>(
        `SELECT id, provider_id, offered_price_pkr
         FROM public.booking_bids
         WHERE id = $1::uuid AND booking_id = $2::uuid AND status = 'pending'
         FOR UPDATE`,
        [bidId, booking.id],
      );
      const bid = bidResult.rows[0];
      if (!bid) {
        throw new NotFoundException('Pending bid was not found for this booking.');
      }

      await this.assertProviderEligible(
        client,
        bid.provider_id,
        booking.category_id,
        booking.id,
      );
      await client.query(
        `UPDATE public.bookings
         SET provider_id = $2::uuid, agreed_price_pkr = $3::numeric, status = 'accepted'
         WHERE id = $1::uuid AND provider_id IS NULL AND status = 'bidding'`,
        [booking.id, bid.provider_id, bid.offered_price_pkr],
      );
      await client.query(
        `UPDATE public.booking_bids
         SET status = CASE WHEN id = $2::uuid THEN 'accepted' ELSE 'rejected' END
         WHERE booking_id = $1::uuid AND status = 'pending'`,
        [booking.id, bid.id],
      );
      await this.walletService.recordAcceptedBooking(client, {
        id: booking.id,
        provider_id: bid.provider_id,
        category_id: booking.category_id,
        offered_amount_pkr: Number(bid.offered_price_pkr),
      });
      await this.notifications.notifyUser(client, bid.provider_id, {
        title_en: 'Your offer was accepted',
        title_ur: 'آپ کی پیشکش قبول کر لی گئی',
        body_en: 'The customer accepted your offer. You can now view their phone and address.',
        body_ur: 'گاہک نے آپ کی پیشکش قبول کر لی ہے۔ اب آپ ان کا فون اور پتہ دیکھ سکتے ہیں۔',
        event_key: `bid-accepted:${booking.id}:${bid.provider_id}`,
        booking_id: booking.id,
      });
      await this.closePendingProviderRequests(client, booking.id, bid.provider_id);

      return {
        booking_id: booking.id,
        provider_id: bid.provider_id,
        agreed_price_pkr: Number(bid.offered_price_pkr),
        status: 'accepted',
      };
    });
  }

  async updateStatus(
    user: AuthenticatedUser,
    bookingId: string,
    nextStatus: AllowedBookingStatus,
  ) {
    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      const providerId = booking.provider_id;
      const agreedPrice = booking.agreed_price_pkr;
      let completedBooking:
        | { provider_id: string; agreed_price_pkr: string }
        | undefined;

      if (nextStatus === AllowedBookingStatus.Cancelled) {
        this.assertBookingParticipant(booking, user);
        if (['completed', 'cancelled', 'disputed'].includes(booking.status)) {
          throw new ConflictException('This booking cannot be cancelled.');
        }
      } else {
        this.assertRole(user, AuthRole.Provider);
        this.assertAssignedProvider(booking, user);
        this.assertValidProviderTransition(booking, nextStatus);
      }

      if (nextStatus === AllowedBookingStatus.Completed) {
        if (!providerId || agreedPrice === null) {
          throw new ConflictException(
            'A provider and agreed price are required to complete a booking.',
          );
        }
        if (
          booking.pricing_mode === 'fixed_visit' &&
          !booking.quote_approved
        ) {
          throw new ConflictException(
            'The customer must approve the provider quote before completion.',
          );
        }
        completedBooking = {
          provider_id: providerId,
          agreed_price_pkr: agreedPrice,
        };
      }

      const result = await client.query(
        `UPDATE public.bookings
         SET status = $2::text,
             completed_at = CASE
               WHEN $2::text = 'completed' THEN NOW()
               ELSE completed_at
             END
         WHERE id = $1::uuid
         RETURNING id, status, completed_at`,
        [booking.id, nextStatus],
      );
      const updatedBooking = result.rows[0];
      if (!updatedBooking) {
        throw new Error('Booking status update returned no row.');
      }

      if (completedBooking) {
        await this.walletService.recordCompletedBooking(client, {
          id: booking.id,
          ...completedBooking,
          category_id: booking.category_id,
        });
        await client.query(
          `UPDATE public.provider_profiles
           SET total_jobs = total_jobs + 1,
               updated_at = NOW()
           WHERE user_id = $1::uuid`,
          [completedBooking.provider_id],
        );
      }

      if (
        nextStatus === AllowedBookingStatus.Cancelled &&
        ['searching', 'bidding', 'expired'].includes(booking.status)
      ) {
        await client.query(
          `UPDATE public.booking_provider_requests
           SET status = 'closed',
               responded_at = NOW()
           WHERE booking_id = $1::uuid AND status = 'pending'`,
          [booking.id],
        );
      }

      if (
        nextStatus === AllowedBookingStatus.Cancelled &&
        user.role === AuthRole.Provider &&
        ['accepted', 'arrived', 'in_progress'].includes(booking.status)
      ) {
        // No free cancellation bypass: retain commission and track accepted-job cancellations.
        await client.query(
          `INSERT INTO public.kyc_and_disputes (
             user_id, booking_id, record_type, doc_or_issue_type, status, admin_notes
           )
           VALUES (
             $1::uuid, $2::uuid, 'dispute', 'provider_cancelled_accepted_job', 'recorded',
             'Provider cancelled an accepted booking; commission retained unless admin waives.'
           )`,
          [user.id, booking.id],
        );
        const cancelCountResult = await client.query<CountRow>(
          `SELECT COUNT(*)::int AS count
           FROM public.kyc_and_disputes
           WHERE user_id = $1::uuid
             AND record_type = 'dispute'
             AND doc_or_issue_type = 'provider_cancelled_accepted_job'`,
          [user.id],
        );
        const cancelCount = cancelCountResult.rows[0]?.count ?? 0;
        if (cancelCount > 2) {
          await client.query(
            `UPDATE public.provider_profiles
             SET is_locked = TRUE,
                 is_online = FALSE,
                 updated_at = NOW()
             WHERE user_id = $1::uuid`,
            [user.id],
          );
          await this.notifications.notifyUser(client, user.id, {
            title_en: 'Account suspended',
            title_ur: 'اکاؤنٹ معطل کر دیا گیا',
            body_en:
              'Your account was suspended after cancelling more than 2 accepted jobs.',
            body_ur:
              '2 سے زیادہ قبول شدہ کام منسوخ کرنے پر آپ کا اکاؤنٹ معطل کر دیا گیا ہے۔',
          });
          await this.notifications.notifyAdmins(client, {
            title_en: 'Provider auto-suspended',
            title_ur: 'پرووائیڈر خودکار معطل',
            body_en:
              'A provider was auto-suspended for cancelling more than 2 accepted jobs.',
            body_ur:
              '2 سے زیادہ قبول شدہ کام منسوخ کرنے پر ایک پرووائیڈر کو معطل کر دیا گیا ہے۔',
          });
        }
      }

      return updatedBooking;
    });
  }

  async declineJob(user: AuthenticatedUser, bookingId: string) {
    this.assertRole(user, AuthRole.Provider);
    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      if (
        booking.provider_id !== null ||
        !['searching', 'bidding', 'expired'].includes(booking.status)
      ) {
        throw new ConflictException('This job is no longer open to decline.');
      }
      await client.query(
        `INSERT INTO public.booking_provider_requests (
           booking_id, provider_id, request_type, status, responded_at
         )
         VALUES ($1::uuid, $2::uuid, COALESCE($3::text, 'broadcast'), 'declined', NOW())
         ON CONFLICT (booking_id, provider_id) DO UPDATE
           SET status = 'declined',
               responded_at = NOW()`,
        [booking.id, user.id, booking.delivery_mode ?? 'broadcast'],
      );
      return {
        booking_id: booking.id,
        status: 'declined',
      };
    });
  }

  private async getBookingForUpdate(
    client: PoolClient,
    bookingId: string,
  ): Promise<BookingWorkflowRow> {
    const result = await client.query<BookingWorkflowRow>(
      `SELECT id, customer_id, provider_id, target_provider_id, delivery_mode,
              broadcasted_at,
              COALESCE(
                expires_at,
                COALESCE(broadcasted_at, created_at) + INTERVAL '60 minutes'
              ) AS expires_at,
              city, address_text, category_id, pricing_mode,
              offered_price_pkr,
              status, agreed_price_pkr, quoted_price_pkr, quote_approved
       FROM public.bookings
       WHERE id = $1::uuid
       FOR UPDATE`,
      [bookingId],
    );
    const booking = result.rows[0];
    if (!booking) {
      throw new NotFoundException('Booking was not found.');
    }
    return booking;
  }

  private async closePendingProviderRequests(
    client: PoolClient,
    bookingId: string,
    acceptedProviderId: string,
  ): Promise<void> {
    const closedResult = await client.query<{ provider_id: string }>(
      `UPDATE public.booking_provider_requests
       SET status = CASE
             WHEN provider_id = $2::uuid THEN 'accepted'
             ELSE 'closed'
           END,
           responded_at = NOW()
       WHERE booking_id = $1::uuid AND status = 'pending'
       RETURNING provider_id`,
      [bookingId, acceptedProviderId],
    );

    const otherProviders = (closedResult?.rows ?? [])
      .map((row) => row.provider_id)
      .filter((providerId) => providerId !== acceptedProviderId);

    for (const otherProviderId of otherProviders) {
      await this.notifications.notifyUser(client, otherProviderId, {
        title_en: 'Job Already Assigned',
        title_ur: 'کام کسی اور کو مل گیا',
        body_en: 'Another provider accepted this customer request.',
        body_ur: 'ایک اور پرووائیڈر نے یہ درخواست قبول کر لی ہے۔',
        event_key: `booking-closed:${bookingId}:${otherProviderId}`,
        booking_id: bookingId,
      });
    }
  }

  private async assertTargetProviderEligible(
    client: PoolClient,
    providerId: string,
    categoryId: number,
    lat: number | null,
    lng: number | null,
    city: string | null,
    addressText: string,
  ): Promise<void> {
    const result = await client.query<EligibleProviderRow>(
      `SELECT pp.user_id
       FROM public.provider_profiles AS pp
       JOIN public.users AS u ON u.id = pp.user_id
       JOIN public.provider_services AS ps
         ON ps.provider_id = pp.user_id AND ps.category_id = $2::int
       JOIN public.service_categories AS category
         ON category.id = ps.category_id AND category.is_active = TRUE
       WHERE pp.user_id = $1::uuid
         AND pp.is_verified = TRUE
         AND pp.is_locked = FALSE
         AND u.is_active = TRUE
         AND (
           (
             $3::double precision IS NOT NULL
             AND $4::double precision IS NOT NULL
             AND pp.current_location IS NOT NULL
             AND ST_DWithin(
               pp.current_location,
               ST_SetSRID(
                 ST_MakePoint($4::double precision, $3::double precision),
                 4326
               )::geography,
               10000
             )
           )
           OR (
             pp.city IS NOT NULL
             AND TRIM(pp.city) <> ''
             AND (
               ($5::text IS NOT NULL AND LOWER(TRIM(pp.city)) = LOWER(TRIM($5::text)))
               OR $6::text ILIKE '%' || TRIM(pp.city) || '%'
             )
           )
         )`,
      [providerId, categoryId, lat, lng, city, addressText],
    );
    if (!result.rows[0]) {
      throw new ForbiddenException(
        'Selected provider must be CNIC verified, active, unlocked, and cover this service and city/radius.',
      );
    }
  }

  private toMobileBooking(booking: MobileBookingRow, role: AuthRole) {
    const isUnacceptedProviderView =
      role === AuthRole.Provider &&
      ['searching', 'bidding', 'expired'].includes(booking.status);

    const providerTotalReviews = Number(booking.provider_total_reviews ?? 0);
    const providerAverageRating =
      providerTotalReviews > 0
        ? Number(booking.provider_average_rating ?? 0)
        : 0;

    const hasReview = Boolean(booking.review_id);
    const reviewVisibleToProvider =
      hasReview && booking.review_moderation_status !== 'hidden';
    const myReview =
      role === AuthRole.Customer && hasReview
        ? {
            id: booking.review_id as string,
            booking_id: booking.id,
            rating: Number(booking.review_rating ?? 0),
            review_text: booking.review_text ?? null,
            moderation_status: booking.review_moderation_status ?? 'active',
            created_at: booking.review_created_at ?? null,
            updated_at: booking.review_updated_at ?? null,
          }
        : role === AuthRole.Provider && reviewVisibleToProvider
          ? {
              id: booking.review_id as string,
              booking_id: booking.id,
              rating: Number(booking.review_rating ?? 0),
              review_text: booking.review_text ?? null,
              moderation_status: booking.review_moderation_status ?? 'active',
              created_at: booking.review_created_at ?? null,
              updated_at: booking.review_updated_at ?? null,
            }
          : null;

    return {
      ...booking,
      customer_phone: isUnacceptedProviderView ? '' : booking.customer_phone,
      address_text: isUnacceptedProviderView
        ? this.maskAddressToAreaCity(booking.address_text)
        : booking.address_text,
      pickup_lat: isUnacceptedProviderView ? null : booking.pickup_lat,
      pickup_lng: isUnacceptedProviderView ? null : booking.pickup_lng,
      offered_price_pkr: Number(booking.offered_price_pkr),
      photo_urls: Array.isArray(booking.photo_urls) ? booking.photo_urls : [],
      provider_average_rating: providerAverageRating,
      provider_total_reviews: providerTotalReviews,
      my_review: myReview,
      agreed_price_pkr:
        booking.agreed_price_pkr === null
          ? null
          : Number(booking.agreed_price_pkr),
      quoted_price_pkr:
        booking.quoted_price_pkr === null
          ? null
          : Number(booking.quoted_price_pkr),
    };
  }

  private maskAddressToAreaCity(addressText: string): string {
    const parts = addressText
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      return parts.slice(-2).join(', ');
    }
    const stripped = addressText
      .replace(
        /\b(?:house|h|street|st|plot|flat|apt|apartment|suite|floor|block|sector|phase|no|#)\s*[-:.#]?\s*[a-z0-9/-]+/gi,
        '',
      )
      .replace(/^[\s,.-]+|[\s,.-]+$/g, '')
      .trim();
    return stripped || 'City area';
  }

  private async assertProviderEligible(
    client: PoolClient,
    providerId: string,
    categoryId: number,
    bookingId: string,
  ): Promise<void> {
    const result = await client.query<EligibleProviderRow>(
      `SELECT pp.user_id
       FROM public.provider_profiles AS pp
       JOIN public.users AS u ON u.id = pp.user_id
       JOIN public.provider_services AS ps
         ON ps.provider_id = pp.user_id AND ps.category_id = $2::int
       JOIN public.service_categories AS category
         ON category.id = ps.category_id AND category.is_active = TRUE
       JOIN public.bookings AS b ON b.id = $3::uuid
       WHERE pp.user_id = $1::uuid
         AND pp.is_online = TRUE
         AND pp.is_verified = TRUE
         AND pp.is_locked = FALSE
         AND u.is_active = TRUE
         AND (
           (
             pp.current_location IS NOT NULL
             AND b.pickup_location IS NOT NULL
             AND ST_DWithin(pp.current_location, b.pickup_location, 10000)
           )
           OR (
             pp.city IS NOT NULL
             AND TRIM(pp.city) <> ''
             AND (
               (b.city IS NOT NULL AND LOWER(TRIM(pp.city)) = LOWER(TRIM(b.city)))
               OR b.address_text ILIKE '%' || TRIM(pp.city) || '%'
             )
           )
         )
       FOR UPDATE OF pp`,
      [providerId, categoryId, bookingId],
    );
    if (!result.rows[0]) {
      throw new ForbiddenException(
        'Provider must be online, verified, unlocked, nearby, and offer this category.',
      );
    }
  }

  private assertAssignedProvider(
    booking: BookingWorkflowRow,
    user: AuthenticatedUser,
  ): void {
    if (booking.provider_id !== user.id) {
      throw new ForbiddenException('This booking is assigned to another provider.');
    }
  }

  private assertBookingParticipant(
    booking: BookingWorkflowRow,
    user: AuthenticatedUser,
  ): void {
    const isCustomer =
      user.role === AuthRole.Customer && booking.customer_id === user.id;
    const isProvider =
      user.role === AuthRole.Provider && booking.provider_id === user.id;
    if (!isCustomer && !isProvider) {
      throw new ForbiddenException('You are not a participant in this booking.');
    }
  }

  private assertValidProviderTransition(
    booking: BookingWorkflowRow,
    nextStatus: AllowedBookingStatus,
  ): void {
    const valid =
      (nextStatus === AllowedBookingStatus.Arrived &&
        booking.status === 'accepted') ||
      (nextStatus === AllowedBookingStatus.InProgress &&
        booking.status === 'arrived' &&
        (booking.pricing_mode !== 'fixed_visit' || booking.quote_approved)) ||
      (nextStatus === AllowedBookingStatus.Completed &&
        booking.status === 'in_progress');
    if (!valid) {
      throw new ConflictException(
        `Cannot change booking status from ${booking.status} to ${nextStatus}.`,
      );
    }
  }

  private assertRole(user: AuthenticatedUser, role: AuthRole): void {
    if (user.role !== role) {
      throw new ForbiddenException(`This action requires the ${role} role.`);
    }
  }
}
