import { AdminService } from './admin.service.js';
import { ReviewKycDto } from './dto/review-kyc.dto.js';
import { UpdateCategoryCommissionDto } from './dto/update-category-commission.dto.js';
import { UpdateProviderCreditLimitDto } from './dto/update-provider-credit-limit.dto.js';
import { SettleWalletDto } from '../wallet/dto/settle-wallet.dto.js';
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
        credit_limit_pkr: number;
        user_id: string;
        full_name: string;
        phone: string;
        is_verified: boolean;
        is_locked: boolean;
        is_online: boolean;
    }[]>;
    getBookings(): Promise<{
        offered_price_pkr: number | null;
        quoted_price_pkr: number | null;
        agreed_price_pkr: number | null;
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
    updateCategoryCommission(categoryId: number, update: UpdateCategoryCommissionDto): Promise<{
        commission_rate_pct: number;
        base_visit_fee_pkr: number;
        id: number;
    }>;
    updateProviderCreditLimit(userId: string, update: UpdateProviderCreditLimitDto): Promise<{
        credit_limit_pkr: number;
        wallet_balance_pkr: number;
        user_id: string;
        is_locked: boolean;
        is_online: boolean;
    }>;
    settleProvider(userId: string, payment: SettleWalletDto): Promise<{
        wallet_balance_pkr: number;
        credit_limit_pkr: number;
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
    getPendingKyc(): Promise<import("./admin.service.js").PendingKycRow[]>;
    reviewKyc(recordId: string, review: ReviewKycDto): Promise<{
        is_verified: boolean;
        reviewed_records: any[];
    }>;
}
