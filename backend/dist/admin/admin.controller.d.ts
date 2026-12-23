import { AdminService } from './admin.service.js';
import { ReviewKycDto } from './dto/review-kyc.dto.js';
import { UpdateCategoryCommissionDto } from './dto/update-category-commission.dto.js';
import { UpdateCommissionSettingsDto } from './dto/update-commission-settings.dto.js';
import { UpdateProviderCommissionLimitsDto } from './dto/update-provider-commission-limits.dto.js';
import { SetProviderLockDto } from './dto/set-provider-lock.dto.js';
import { UpdateProviderSkillsDto } from './dto/update-provider-skills.dto.js';
import { SettleWalletDto } from '../wallet/dto/settle-wallet.dto.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { DeleteBookingsDto } from './dto/delete-bookings.dto.js';
import { ModerateReviewDto } from './dto/moderate-review.dto.js';
export declare class AdminController {
    private readonly adminService;
    constructor(adminService: AdminService);
    getCategories(): Promise<{
        base_visit_fee_pkr: number;
        commission_rate_pct: number;
        id: number;
        slug: string;
        name_en: string;
        name_ur: string;
        pricing_mode: string;
        is_active: boolean;
    }[]>;
    getProviders(): Promise<{
        wallet_balance_pkr: number;
        commission_block_limit_pkr: number | null;
        commission_block_limit_pkr_override: number | null;
        portfolio_photo_urls: string[];
        user_id: string;
        full_name: string;
        phone: string | null;
        category_ids: number[];
        picked_customers_count: number;
        commission_block_limit_picked_count: number | null;
        commission_block_limit_picked_count_override: number | null;
        is_verified: boolean;
        is_locked: boolean;
        is_online: boolean;
    }[]>;
    getBookings(): Promise<{
        offered_price_pkr: number | null;
        quoted_price_pkr: number | null;
        agreed_price_pkr: number | null;
        photo_urls: string[];
        id: string;
        category_name: string;
        pricing_mode: string;
        status: string;
        address_text: string;
        customer_name: string;
        provider_name: string | null;
        created_at: Date;
        completed_at: Date | null;
    }[]>;
    deleteBookings(user: AuthenticatedUser, request: DeleteBookingsDto): Promise<{
        success: boolean;
        deleted_count: number;
    }>;
    deleteBooking(user: AuthenticatedUser, bookingId: string): Promise<{
        success: boolean;
        deleted_count: number;
    }>;
    getCommissionSettings(): Promise<{
        commission_block_limit_pkr: number | null;
        commission_block_limit_picked_count: number | null;
        flat_lead_fee_pkr: number;
    }>;
    updateCommissionSettings(update: UpdateCommissionSettingsDto): Promise<{
        commission_block_limit_pkr: number | null;
        commission_block_limit_picked_count: number | null;
        flat_lead_fee_pkr: number;
    }>;
    updateCategoryCommission(categoryId: number, update: UpdateCategoryCommissionDto): Promise<{
        commission_rate_pct: number;
        base_visit_fee_pkr: number;
        id: number;
    }>;
    updateProviderCommissionLimits(userId: string, update: UpdateProviderCommissionLimitsDto): Promise<any>;
    setProviderLock(userId: string, update: SetProviderLockDto): Promise<{
        wallet_balance_pkr: number;
        user_id: string;
        is_locked: boolean;
        is_online: boolean;
        picked_customers_count: number;
    }>;
    updateProviderSkills(userId: string, update: UpdateProviderSkillsDto): Promise<{
        user_id: string;
        category_ids: number[];
    }>;
    settleProvider(userId: string, payment: SettleWalletDto): Promise<{
        wallet_balance_pkr: number;
        picked_customers_count: number;
        commission_block_limit_pkr: number | null;
        commission_block_limit_picked_count: number | null;
        is_locked: boolean;
        is_online: boolean;
        ledger_entry: {
            amount_pkr: number;
            id: string;
            booking_id: string | null;
            entry_type: string;
            payment_reference: string | null;
            payment_method: import("../wallet/dto/settle-wallet.dto.js").SettlementMethod | null;
            created_at: Date;
        };
    }>;
    settleAndUnlockProvider(userId: string, payment: SettleWalletDto): Promise<{
        wallet_balance_pkr: number;
        picked_customers_count: number;
        commission_block_limit_pkr: number | null;
        commission_block_limit_picked_count: number | null;
        is_locked: boolean;
        is_online: boolean;
        ledger_entry: {
            amount_pkr: number;
            id: string;
            booking_id: string | null;
            entry_type: string;
            payment_reference: string | null;
            payment_method: import("../wallet/dto/settle-wallet.dto.js").SettlementMethod | null;
            created_at: Date;
        };
    }>;
    waiveBookingCommission(bookingId: string): Promise<{
        booking_id: string;
        provider_id: string;
        waived_amount_pkr: number;
    }>;
    getPendingKyc(): Promise<import("./admin.service.js").PendingKycRow[]>;
    reviewKyc(recordId: string, review: ReviewKycDto): Promise<{
        is_verified: boolean;
        reviewed_records: any[];
    }>;
    getReviews(status?: string): Promise<{
        id: string;
        booking_id: string;
        provider_id: string;
        category_name: string;
        booking_city: string | null;
        customer_label: string;
        provider_name: string;
        provider_average_rating: number;
        provider_total_reviews: number;
        rating: number;
        review_text: string | null;
        is_verified: boolean;
        moderation_status: "active" | "hidden" | "reported";
        moderation_reason: string | null;
        moderated_at: Date | null;
        created_at: Date;
        updated_at: Date;
        audit_trail: any[];
    }[]>;
    moderateReview(user: AuthenticatedUser, reviewId: string, moderation: ModerateReviewDto): Promise<{
        review_id: string;
        rating: number;
        moderation_status: "active" | "hidden" | "reported";
        moderation_reason: string | null;
        provider_rating: import("../reviews/rating-recalculator.js").ProviderRatingAggregate;
    }>;
}
