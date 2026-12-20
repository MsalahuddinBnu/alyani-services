var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BadRequestException, ConflictException, Injectable, NotFoundException, } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { KycDecision } from './dto/review-kyc.dto.js';
import { WalletService } from '../wallet/wallet.service.js';
let AdminService = class AdminService {
    database;
    notifications;
    walletService;
    constructor(database, notifications, walletService) {
        this.database = database;
        this.notifications = notifications;
        this.walletService = walletService;
    }
    async getCategories() {
        const result = await this.database.query(`SELECT id, slug, name_en, name_ur, pricing_mode, base_visit_fee_pkr,
              commission_rate_pct, is_active
       FROM public.service_categories
       ORDER BY id ASC`);
        return result.rows.map((category) => ({
            ...category,
            base_visit_fee_pkr: Number(category.base_visit_fee_pkr),
            commission_rate_pct: Number(category.commission_rate_pct),
        }));
    }
    async getProviders() {
        const result = await this.database.query(`SELECT profile.user_id, users.full_name, users.phone,
              profile.wallet_balance_pkr, profile.credit_limit_pkr,
              profile.is_verified, profile.is_locked, profile.is_online
       FROM public.provider_profiles AS profile
       JOIN public.users AS users ON users.id = profile.user_id
       WHERE users.role = 'provider'
       ORDER BY users.full_name ASC, users.phone ASC`);
        return result.rows.map((provider) => ({
            ...provider,
            wallet_balance_pkr: Number(provider.wallet_balance_pkr),
            credit_limit_pkr: Number(provider.credit_limit_pkr),
        }));
    }
    async getBookings() {
        const result = await this.database.query(`SELECT b.id, category.name_en AS category_name, b.pricing_mode,
              b.status, b.address_text, customer.full_name AS customer_name,
              provider.full_name AS provider_name, b.offered_price_pkr,
              b.quoted_price_pkr, b.agreed_price_pkr, b.created_at,
              b.completed_at
       FROM public.bookings AS b
       JOIN public.service_categories AS category ON category.id = b.category_id
       JOIN public.users AS customer ON customer.id = b.customer_id
       LEFT JOIN public.users AS provider ON provider.id = b.provider_id
       ORDER BY b.created_at DESC, b.id DESC
       LIMIT 100`);
        return result.rows.map((booking) => ({
            ...booking,
            offered_price_pkr: booking.offered_price_pkr === null
                ? null
                : Number(booking.offered_price_pkr),
            quoted_price_pkr: booking.quoted_price_pkr === null
                ? null
                : Number(booking.quoted_price_pkr),
            agreed_price_pkr: booking.agreed_price_pkr === null
                ? null
                : Number(booking.agreed_price_pkr),
        }));
    }
    settleProvider(userId, payment) {
        return this.walletService.settleProvider(userId, payment);
    }
    async updateCategoryCommission(categoryId, update) {
        if (update.commission_rate_pct === undefined &&
            update.base_visit_fee_pkr === undefined) {
            throw new BadRequestException('At least one category price field is required.');
        }
        const result = await this.database.query(`UPDATE public.service_categories
       SET commission_rate_pct = COALESCE($2, commission_rate_pct),
           base_visit_fee_pkr = COALESCE($3, base_visit_fee_pkr)
       WHERE id = $1
       RETURNING id, commission_rate_pct, base_visit_fee_pkr`, [
            categoryId,
            update.commission_rate_pct ?? null,
            update.base_visit_fee_pkr ?? null,
        ]);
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
    async updateProviderCreditLimit(userId, update) {
        if (update.credit_limit_pkr === undefined &&
            update.is_locked === undefined) {
            throw new BadRequestException('A credit limit or lock status must be provided.');
        }
        const result = await this.database.query(`UPDATE public.provider_profiles
       SET credit_limit_pkr = COALESCE($2, credit_limit_pkr),
           is_locked = CASE
             WHEN $3::boolean IS NOT NULL THEN $3
             WHEN $2::numeric IS NOT NULL
               AND wallet_balance_pkr >= $2::numeric THEN TRUE
             ELSE is_locked
           END,
           is_online = CASE
             WHEN $3::boolean IS TRUE THEN FALSE
             WHEN $3::boolean IS NULL
               AND $2::numeric IS NOT NULL
               AND wallet_balance_pkr >= $2::numeric THEN FALSE
             ELSE is_online
           END,
           updated_at = NOW()
       WHERE user_id = $1
       RETURNING user_id, credit_limit_pkr, wallet_balance_pkr,
                 is_locked, is_online`, [
            userId,
            update.credit_limit_pkr ?? null,
            update.is_locked ?? null,
        ]);
        const profile = result.rows[0];
        if (!profile) {
            throw new NotFoundException('Provider profile was not found.');
        }
        return {
            ...profile,
            credit_limit_pkr: Number(profile.credit_limit_pkr),
            wallet_balance_pkr: Number(profile.wallet_balance_pkr),
        };
    }
    async getPendingKyc() {
        const result = await this.database.query(`SELECT k.id, k.user_id, u.phone, u.full_name, k.cnic_number,
              k.doc_or_issue_type, k.storage_path, k.status, k.created_at
       FROM public.kyc_and_disputes AS k
       JOIN public.users AS u ON u.id = k.user_id
       WHERE k.record_type = 'kyc_doc' AND k.status = 'pending'
       ORDER BY k.created_at ASC, k.id ASC`);
        return result.rows;
    }
    async reviewKyc(recordId, review) {
        return this.database.transaction(async (client) => {
            const recordResult = await client.query(`SELECT id, user_id, record_type, status
         FROM public.kyc_and_disputes
         WHERE id = $1
         FOR UPDATE`, [recordId]);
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
            const profileResult = await client.query(`UPDATE public.provider_profiles
         SET is_verified = $2, updated_at = NOW()
         WHERE user_id = $1`, [record.user_id, approved]);
            if (profileResult.rowCount !== 1) {
                throw new NotFoundException('Provider profile was not found.');
            }
            const status = approved ? 'approved' : 'rejected';
            const reviewedResult = await client.query(`UPDATE public.kyc_and_disputes
         SET status = $2, admin_notes = $3
         WHERE user_id = $1 AND record_type = 'kyc_doc' AND status = 'pending'
         RETURNING id, user_id, cnic_number, status, admin_notes, created_at`, [record.user_id, status, review.admin_notes?.trim() ?? null]);
            await this.notifications.notifyUser(client, record.user_id, approved
                ? {
                    title_en: 'Account Approved!',
                    title_ur: 'اکاؤنٹ منظور ہو گیا',
                    body_en: 'Your provider account is verified and ready to receive jobs.',
                    body_ur: 'آپ کا پرووائیڈر اکاؤنٹ تصدیق ہو گیا ہے اور کام وصول کرنے کے لیے تیار ہے۔',
                }
                : {
                    title_en: 'KYC Review Update',
                    title_ur: 'شناختی تصدیق کا فیصلہ',
                    body_en: 'Your KYC documents were not approved. Review the admin notes and resubmit.',
                    body_ur: 'آپ کی شناختی دستاویزات منظور نہیں ہوئیں۔ ایڈمن کے نوٹس دیکھ کر دوبارہ جمع کروائیں۔',
                });
            return {
                is_verified: approved,
                reviewed_records: reviewedResult.rows,
            };
        });
    }
};
AdminService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService,
        NotificationsService,
        WalletService])
], AdminService);
export { AdminService };
//# sourceMappingURL=admin.service.js.map