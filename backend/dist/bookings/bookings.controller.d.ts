import type { AuthenticatedUser } from '../auth/auth.types.js';
import { BookingsService } from './bookings.service.js';
import { CreateBidDto } from './dto/create-bid.dto.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';
import { ProviderQuoteDto } from './dto/provider-quote.dto.js';
import { RequestProviderDto } from './dto/request-provider.dto.js';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto.js';
export declare class BookingsController {
    private readonly bookingsService;
    constructor(bookingsService: BookingsService);
    create(user: AuthenticatedUser, request: CreateBookingDto): Promise<{
        offered_price_pkr: number;
        agreed_price_pkr: null;
        base_visit_fee_pkr: number;
        id: string;
        pricing_mode: "fixed_visit" | "bidding";
        status: string;
        city?: string | null;
        delivery_mode?: string;
        target_provider_id?: string | null;
        booking_details?: Record<string, unknown>;
        created_at: Date;
    }>;
    findAvailable(user: AuthenticatedUser): Promise<{
        address_text: string;
        offered_price_pkr: number;
        lat: null;
        lng: null;
        distance_km: number | null;
        id: string;
        category_id: number;
        category_slug: string;
        category_name: string;
        pricing_mode: "fixed_visit" | "bidding";
        status: string;
        city: string | null;
        delivery_mode: string | null;
        is_direct_request: boolean;
        booking_details: Record<string, unknown> | null;
        description: string;
        created_at: Date;
    }[]>;
    findMine(user: AuthenticatedUser): Promise<{
        customer_phone: string;
        address_text: string;
        pickup_lat: number | null;
        pickup_lng: number | null;
        offered_price_pkr: number;
        agreed_price_pkr: number | null;
        quoted_price_pkr: number | null;
        id: string;
        customer_id: string;
        provider_id: string | null;
        target_provider_id: string | null;
        delivery_mode: string | null;
        city: string | null;
        booking_details: Record<string, unknown> | null;
        category_id: number;
        category_name: string;
        pricing_mode: "fixed_visit" | "bidding";
        status: string;
        provider_lat: number | null;
        provider_lng: number | null;
        description: string;
        work_notes: string | null;
        quote_approved: boolean;
        created_at: Date;
        customer_name: string;
        provider_name: string | null;
        provider_phone: string | null;
        provider_is_verified: boolean | null;
    }[]>;
    requestProvider(user: AuthenticatedUser, bookingId: string, request: RequestProviderDto): Promise<{
        booking_id: string;
        provider_id: string;
        status: string;
        already_requested: boolean;
    }>;
    broadcastBooking(user: AuthenticatedUser, bookingId: string): Promise<{
        booking_id: string;
        delivery_mode: string;
        notified_count: number;
    }>;
    acceptFixedVisit(user: AuthenticatedUser, bookingId: string, body?: {
        counter_offer_pkr?: number;
    }): Promise<any>;
    quote(user: AuthenticatedUser, bookingId: string, quote: ProviderQuoteDto): Promise<any>;
    approveQuote(user: AuthenticatedUser, bookingId: string): Promise<any>;
    listBids(user: AuthenticatedUser, bookingId: string): Promise<{
        offered_price_pkr: number;
        id: string;
        booking_id: string;
        provider_id: string;
        provider_name: string;
        provider_is_verified: boolean;
        eta_minutes: number;
        note: string | null;
        status: string;
        created_at: Date;
    }[]>;
    createBid(user: AuthenticatedUser, bookingId: string, bid: CreateBidDto): Promise<any>;
    acceptBid(user: AuthenticatedUser, bookingId: string, bidId: string): Promise<{
        booking_id: string;
        provider_id: string;
        agreed_price_pkr: number;
        status: string;
    }>;
    updateStatus(user: AuthenticatedUser, bookingId: string, update: UpdateBookingStatusDto): Promise<any>;
}
