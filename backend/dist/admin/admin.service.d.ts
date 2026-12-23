import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { ModerateReviewDto } from './dto/moderate-review.dto.js';
import type { ReviewKycDto } from './dto/review-kyc.dto.js';
import type { UpdateCategoryCommissionDto } from './dto/update-category-commission.dto.js';
import type { UpdateCommissionSettingsDto } from './dto/update-commission-settings.dto.js';
import type { UpdateProviderCommissionLimitsDto } from './dto/update-provider-commission-limits.dto.js';
import { WalletService } from '../wallet/wallet.service.js';
import type { SettleWalletDto } from '../wallet/dto/settle-wallet.dto.js';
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
export declare class AdminService {
    private readonly database;
    private readonly notifications;
    private readonly walletService;
    constructor(database: DatabaseService, notifications: NotificationsService, walletService: WalletService);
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
    deleteBookings(bookingIds: string[], adminUserId: string): Promise<{
        success: boolean;
        deleted_count: number;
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
    setProviderLock(userId: string, isLocked: boolean): Promise<{
        wallet_balance_pkr: number;
        user_id: string;
        is_locked: boolean;
        is_online: boolean;
        picked_customers_count: number;
    }>;
    updateProviderSkills(userId: string, categoryIds: number[]): Promise<{
        user_id: string;
        category_ids: number[];
    }>;
    updateCategoryCommission(categoryId: number, update: UpdateCategoryCommissionDto): Promise<{
        commission_rate_pct: number;
        base_visit_fee_pkr: number;
        id: number;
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
    updateProviderCommissionLimits(userId: string, update: UpdateProviderCommissionLimitsDto): Promise<any>;
    waiveBookingCommission(bookingId: string): Promise<{
        booking_id: string;
        provider_id: string;
        waived_amount_pkr: number;
    }>;
    getPendingKyc(): Promise<PendingKycRow[]>;
    reviewKyc(recordId: string, review: ReviewKycDto): Promise<{
        is_verified: boolean;
        reviewed_records: any[];
    }>;
    getReviews(statusFilter?: string): Promise<{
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
    moderateReview(reviewId: string, adminUserId: string, moderation: ModerateReviewDto): Promise<{
        review_id: string;
        rating: number;
        moderation_status: "active" | "hidden" | "reported";
        moderation_reason: string | null;
        provider_rating: import("../reviews/rating-recalculator.js").ProviderRatingAggregate;
    }>;
}
