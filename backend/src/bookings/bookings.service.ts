import {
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
import { AllowedBookingStatus } from './bookings.types.js';
import type { CreateBidDto } from './dto/create-bid.dto.js';
import type { CreateBookingDto } from './dto/create-booking.dto.js';
import type { ProviderQuoteDto } from './dto/provider-quote.dto.js';

type PricingMode = 'fixed_visit' | 'bidding';

interface CategoryPricingRow extends QueryResultRow {
  id: number;
  pricing_mode: PricingMode;
  base_visit_fee_pkr: string;
}

interface CreatedBookingRow extends QueryResultRow {
  id: string;
  pricing_mode: PricingMode;
  status: string;
  offered_price_pkr: string;
  agreed_price_pkr: string | null;
  created_at: Date;
}

interface BookingWorkflowRow extends QueryResultRow {
  id: string;
  customer_id: string;
  provider_id: string | null;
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

interface AvailableBookingRow extends QueryResultRow {
  id: string;
  category_id: number;
  category_slug: string;
  category_name: string;
  pricing_mode: PricingMode;
  status: string;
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
  created_at: Date;
  customer_name: string;
  customer_phone: string;
  provider_name: string | null;
  provider_phone: string | null;
  provider_is_verified: boolean | null;
}

interface AcceptedBidRow extends QueryResultRow {
  id: string;
  provider_id: string;
  offered_price_pkr: string;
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
      `SELECT id, pricing_mode, base_visit_fee_pkr
       FROM public.service_categories
       WHERE id = $1 AND is_active = TRUE`,
      [request.category_id],
    );
    const category = categoryResult.rows[0];
    if (!category) {
      throw new NotFoundException('Active service category was not found.');
    }

    const rawAddress = request.address_text.trim();
    const city = request.city?.trim();
    const addressText =
      city && !rawAddress.toLowerCase().includes(city.toLowerCase())
        ? `${rawAddress}, ${city}`
        : rawAddress;
    const hasCoordinates = request.lat != null && request.lng != null;
    const status = category.pricing_mode === 'bidding' ? 'bidding' : 'searching';
    const result = await this.database.query<CreatedBookingRow>(
      `INSERT INTO public.bookings (
         customer_id, category_id, pricing_mode, status, pickup_location,
         address_text, description, offered_price_pkr, agreed_price_pkr
       )
       VALUES (
         $1, $2, $3, $4,
         CASE
           WHEN $5::double precision IS NOT NULL
             AND $6::double precision IS NOT NULL
           THEN ST_SetSRID(ST_MakePoint($6, $5), 4326)::geography
           ELSE NULL
         END,
         $7, $8, $9, NULL
       )
       RETURNING id, pricing_mode, status, offered_price_pkr,
                 agreed_price_pkr, created_at`,
      [
        user.id,
        category.id,
        category.pricing_mode,
        status,
        hasCoordinates ? request.lat : null,
        hasCoordinates ? request.lng : null,
        addressText,
        request.description.trim(),
        request.offered_price_pkr,
      ],
    );
    const booking = result.rows[0];
    if (!booking) {
      throw new Error('Booking insert returned no row.');
    }

    return {
      ...booking,
      offered_price_pkr: Number(booking.offered_price_pkr),
      agreed_price_pkr: null,
      base_visit_fee_pkr: Number(category.base_visit_fee_pkr),
    };
  }

  async findAvailable(user: AuthenticatedUser) {
    this.assertRole(user, AuthRole.Provider);
    const eligible = await this.database.query<EligibleProviderRow>(
      `SELECT pp.user_id
       FROM public.provider_profiles AS pp
       JOIN public.users AS u ON u.id = pp.user_id
       WHERE pp.user_id = $1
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
      `SELECT b.id, b.category_id, category.slug AS category_slug,
              category.name_en AS category_name, b.pricing_mode, b.status,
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
       JOIN public.provider_profiles AS pp ON pp.user_id = $1
       JOIN public.users AS u ON u.id = pp.user_id
       JOIN public.provider_services AS ps
         ON ps.provider_id = pp.user_id AND ps.category_id = b.category_id
       JOIN public.service_categories AS category
         ON category.id = b.category_id AND category.is_active = TRUE
       WHERE b.status IN ('searching', 'bidding')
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
             AND b.address_text ILIKE '%' || TRIM(pp.city) || '%'
           )
         )
       ORDER BY distance_km ASC NULLS LAST, b.created_at DESC`,
      [user.id],
    );

    return result.rows.map((booking) => ({
      ...booking,
      offered_price_pkr: Number(booking.offered_price_pkr),
      lat: booking.lat === null ? null : Number(booking.lat),
      lng: booking.lng === null ? null : Number(booking.lng),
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
      `SELECT b.id, b.customer_id, b.provider_id, b.category_id,
              category.name_en AS category_name, b.pricing_mode, b.status,
              ST_Y(b.pickup_location::geometry) AS pickup_lat,
              ST_X(b.pickup_location::geometry) AS pickup_lng,
              ST_Y(profile.current_location::geometry) AS provider_lat,
              ST_X(profile.current_location::geometry) AS provider_lng,
              b.address_text, b.description, b.offered_price_pkr,
              b.agreed_price_pkr, b.quoted_price_pkr, b.work_notes,
              b.quote_approved, b.created_at,
              customer.full_name AS customer_name,
              customer.phone AS customer_phone,
              provider.full_name AS provider_name,
              provider.phone AS provider_phone,
              profile.is_verified AS provider_is_verified
       FROM public.bookings AS b
       JOIN public.service_categories AS category
         ON category.id = b.category_id
       JOIN public.users AS customer ON customer.id = b.customer_id
       LEFT JOIN public.users AS provider ON provider.id = b.provider_id
       LEFT JOIN public.provider_profiles AS profile
         ON profile.user_id = b.provider_id
       WHERE b.customer_id = $1 OR b.provider_id = $1
       ORDER BY b.created_at DESC
       LIMIT 50`,
      [user.id],
    );

    return result.rows.map((booking) => this.toMobileBooking(booking));
  }

  async acceptFixedVisit(user: AuthenticatedUser, bookingId: string) {
    this.assertRole(user, AuthRole.Provider);

    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      if (booking.pricing_mode !== 'fixed_visit' || booking.status !== 'searching') {
        throw new ConflictException('This fixed-visit booking is no longer open.');
      }

      await this.assertProviderEligible(
        client,
        user.id,
        booking.category_id,
        booking.id,
      );
      const result = await client.query(
        `UPDATE public.bookings
         SET provider_id = $2, status = 'accepted'
         WHERE id = $1
         RETURNING id, provider_id, status, agreed_price_pkr`,
        [booking.id, user.id],
      );
      const accepted = result.rows[0];
      if (!accepted) {
        throw new Error('Booking acceptance returned no row.');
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
      });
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
         SET quoted_price_pkr = $2,
             work_notes = $3,
             quote_approved = FALSE
         WHERE id = $1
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
         WHERE id = $1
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

  async createBid(user: AuthenticatedUser, bookingId: string, bid: CreateBidDto) {
    this.assertRole(user, AuthRole.Provider);

    return this.database.transaction(async (client) => {
      const booking = await this.getBookingForUpdate(client, bookingId);
      if (booking.pricing_mode !== 'bidding' || booking.status !== 'bidding') {
        throw new ConflictException('This bidding booking is no longer open.');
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
         VALUES ($1, $2, $3, $4, $5)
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

      const bidResult = await client.query<AcceptedBidRow>(
        `SELECT id, provider_id, offered_price_pkr
         FROM public.booking_bids
         WHERE id = $1 AND booking_id = $2 AND status = 'pending'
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
         SET provider_id = $2, agreed_price_pkr = $3, status = 'accepted'
         WHERE id = $1`,
        [booking.id, bid.provider_id, bid.offered_price_pkr],
      );
      await client.query(
        `UPDATE public.booking_bids
         SET status = CASE WHEN id = $2 THEN 'accepted' ELSE 'rejected' END
         WHERE booking_id = $1 AND status = 'pending'`,
        [booking.id, bid.id],
      );
      await this.walletService.recordAcceptedBooking(client, {
        id: booking.id,
        provider_id: bid.provider_id,
        category_id: booking.category_id,
        offered_amount_pkr: Number(bid.offered_price_pkr),
      });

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
         SET status = $2,
             completed_at = CASE
               WHEN $2::varchar = 'completed' THEN NOW()
               ELSE completed_at
             END
         WHERE id = $1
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
      }

      return updatedBooking;
    });
  }

  private async getBookingForUpdate(
    client: PoolClient,
    bookingId: string,
  ): Promise<BookingWorkflowRow> {
    const result = await client.query<BookingWorkflowRow>(
      `SELECT id, customer_id, provider_id, category_id, pricing_mode,
              offered_price_pkr,
              status, agreed_price_pkr, quoted_price_pkr, quote_approved
       FROM public.bookings
       WHERE id = $1
       FOR UPDATE`,
      [bookingId],
    );
    const booking = result.rows[0];
    if (!booking) {
      throw new NotFoundException('Booking was not found.');
    }
    return booking;
  }

  private toMobileBooking(booking: MobileBookingRow) {
    return {
      ...booking,
      offered_price_pkr: Number(booking.offered_price_pkr),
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
         ON ps.provider_id = pp.user_id AND ps.category_id = $2
       JOIN public.service_categories AS category
         ON category.id = ps.category_id AND category.is_active = TRUE
       JOIN public.bookings AS b ON b.id = $3
       WHERE pp.user_id = $1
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
             AND b.address_text ILIKE '%' || TRIM(pp.city) || '%'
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
