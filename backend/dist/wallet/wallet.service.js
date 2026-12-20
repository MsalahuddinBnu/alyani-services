var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, } from '@nestjs/common';
import { AuthRole } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
let WalletService = class WalletService {
    database;
    constructor(database) {
        this.database = database;
    }
    async recordCompletedBooking(client, booking) {
        const commissionResult = await client.query(`INSERT INTO public.wallet_ledger (
         provider_id, booking_id, entry_type, amount_pkr
       )
       SELECT $1, $2, 'commission_due',
              ROUND($3::numeric * category.commission_rate_pct / 100, 2)
       FROM public.service_categories AS category
       WHERE category.id = $4
       RETURNING amount_pkr`, [
            booking.provider_id,
            booking.id,
            booking.agreed_price_pkr,
            booking.category_id,
        ]);
        const commission = commissionResult.rows[0];
        if (!commission) {
            throw new NotFoundException('Booking service category was not found.');
        }
        await client.query(`UPDATE public.bookings
       SET platform_commission_pkr = $2
       WHERE id = $1`, [booking.id, commission.amount_pkr]);
        const profileResult = await client.query(`UPDATE public.provider_profiles
       SET wallet_balance_pkr = wallet_balance_pkr + $2::numeric,
           is_locked = CASE
             WHEN wallet_balance_pkr + $2::numeric >= credit_limit_pkr THEN TRUE
             ELSE is_locked
           END,
           is_online = CASE
             WHEN wallet_balance_pkr + $2::numeric >= credit_limit_pkr THEN FALSE
             ELSE is_online
           END,
           updated_at = NOW()
       WHERE user_id = $1
       RETURNING wallet_balance_pkr, credit_limit_pkr, is_locked, is_online`, [booking.provider_id, commission.amount_pkr]);
        if (!profileResult.rows[0]) {
            throw new NotFoundException('Provider wallet profile was not found.');
        }
    }
    async getMyWallet(user) {
        this.assertProvider(user);
        const profileResult = await this.database.query(`SELECT wallet_balance_pkr, credit_limit_pkr, is_locked, is_online
       FROM public.provider_profiles
       WHERE user_id = $1`, [user.id]);
        const profile = profileResult.rows[0];
        if (!profile) {
            throw new NotFoundException('Provider wallet profile was not found.');
        }
        const ledgerResult = await this.database.query(`SELECT id, booking_id, entry_type, amount_pkr, payment_reference,
              payment_method, created_at
       FROM public.wallet_ledger
       WHERE provider_id = $1
       ORDER BY created_at DESC, id DESC`, [user.id]);
        return {
            wallet_balance_pkr: Number(profile.wallet_balance_pkr),
            credit_limit_pkr: Number(profile.credit_limit_pkr),
            is_locked: profile.is_locked,
            is_online: profile.is_online,
            ledger: ledgerResult.rows.map((entry) => ({
                ...entry,
                amount_pkr: Number(entry.amount_pkr),
            })),
        };
    }
    async settle(user, payment) {
        this.assertProvider(user);
        return this.settleProvider(user.id, payment);
    }
    async settleProvider(providerId, payment) {
        const paymentReference = payment.payment_reference.trim();
        if (!paymentReference) {
            throw new BadRequestException('Payment reference cannot be empty.');
        }
        return this.database.transaction(async (client) => {
            const profileResult = await client.query(`SELECT wallet_balance_pkr, credit_limit_pkr, is_locked, is_online
         FROM public.provider_profiles
         WHERE user_id = $1
         FOR UPDATE`, [providerId]);
            const profile = profileResult.rows[0];
            if (!profile) {
                throw new NotFoundException('Provider wallet profile was not found.');
            }
            const previousSettlement = await client.query(`SELECT id FROM public.wallet_ledger
         WHERE provider_id = $1
           AND payment_method = $2
           AND payment_reference = $3
           AND entry_type = 'topup_settlement'`, [providerId, payment.payment_method, paymentReference]);
            if (previousSettlement.rows[0]) {
                throw new ConflictException('This payment reference was already settled.');
            }
            const updateResult = await client.query(`UPDATE public.provider_profiles
         SET wallet_balance_pkr = wallet_balance_pkr - $2::numeric,
             is_locked = CASE
               WHEN wallet_balance_pkr - $2::numeric < credit_limit_pkr THEN FALSE
               ELSE is_locked
             END,
             updated_at = NOW()
         WHERE user_id = $1
           AND wallet_balance_pkr >= $2::numeric
         RETURNING wallet_balance_pkr, credit_limit_pkr, is_locked, is_online`, [providerId, payment.amount_pkr]);
            const updatedProfile = updateResult.rows[0];
            if (!updatedProfile) {
                throw new BadRequestException('Settlement amount exceeds the outstanding wallet balance.');
            }
            const ledgerResult = await client.query(`INSERT INTO public.wallet_ledger (
           provider_id, entry_type, amount_pkr, payment_reference, payment_method
         )
         VALUES ($1, 'topup_settlement', -$2::numeric, $3, $4)
         RETURNING id, booking_id, entry_type, amount_pkr, payment_reference,
                   payment_method, created_at`, [
                providerId,
                payment.amount_pkr,
                paymentReference,
                payment.payment_method,
            ]);
            const ledgerEntry = ledgerResult.rows[0];
            if (!ledgerEntry) {
                throw new Error('Wallet settlement insert returned no row.');
            }
            return {
                wallet_balance_pkr: Number(updatedProfile.wallet_balance_pkr),
                credit_limit_pkr: Number(updatedProfile.credit_limit_pkr),
                is_locked: updatedProfile.is_locked,
                is_online: updatedProfile.is_online,
                ledger_entry: {
                    ...ledgerEntry,
                    amount_pkr: Number(ledgerEntry.amount_pkr),
                },
            };
        });
    }
    assertProvider(user) {
        if (user.role !== AuthRole.Provider) {
            throw new ForbiddenException('This wallet is only available to providers.');
        }
    }
};
WalletService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService])
], WalletService);
export { WalletService };
//# sourceMappingURL=wallet.service.js.map