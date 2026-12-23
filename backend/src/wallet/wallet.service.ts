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
import type { SettlementMethod, SettleWalletDto } from './dto/settle-wallet.dto.js';

interface WalletProfileRow extends QueryResultRow {
  wallet_balance_pkr: string;
  picked_customers_count: number;
  commission_block_limit_pkr: string | null;
  commission_block_limit_picked_count: number | null;
  is_locked: boolean;
  is_online: boolean;
}

interface LedgerEntryRow extends QueryResultRow {
  id: string;
  booking_id: string | null;
  entry_type: string;
  amount_pkr: string;
  payment_reference: string | null;
  payment_method: SettlementMethod | null;
  created_at: Date;
}

interface CommissionRow extends QueryResultRow {
  amount_pkr: string;
}

interface CommissionLedgerRow extends QueryResultRow {
  id: string;
}

interface SettlementReferenceRow extends QueryResultRow {
  id: string;
}

export interface CompletedBooking {
  id: string;
  provider_id: string;
  category_id: number;
  agreed_price_pkr: string;
}

export interface AcceptedBooking {
  id: string;
  provider_id: string;
  category_id: number;
  offered_amount_pkr: number;
}

@Injectable()
export class WalletService {
  constructor(private readonly database: DatabaseService) {}

  async recordAcceptedBooking(
    client: PoolClient,
    booking: AcceptedBooking,
  ): Promise<void> {
    const commissionResult = await client.query<CommissionRow>(
      `INSERT INTO public.wallet_ledger (
         provider_id, booking_id, entry_type, amount_pkr
       )
       SELECT $1, $2, 'commission_due',
              CASE
                WHEN $3::numeric > 0
                  THEN ROUND(
                    $3::numeric * category.commission_rate_pct / 100,
                    2
                  )
                ELSE settings.flat_lead_fee_pkr
              END
       FROM public.service_categories AS category
       CROSS JOIN public.platform_commission_settings AS settings
       WHERE category.id = $4 AND settings.id = 1
       RETURNING amount_pkr`,
      [
        booking.provider_id,
        booking.id,
        booking.offered_amount_pkr,
        booking.category_id,
      ],
    );
    const commission = commissionResult.rows[0];
    if (!commission) {
      throw new NotFoundException('Booking service category was not found.');
    }

    await client.query(
      `UPDATE public.bookings
       SET platform_commission_pkr = $2
       WHERE id = $1`,
      [booking.id, commission.amount_pkr],
    );
    await this.addCommissionBalance(
      client,
      booking.provider_id,
      commission.amount_pkr,
      true,
    );
  }

  async recordCompletedBooking(
    client: PoolClient,
    booking: CompletedBooking,
  ): Promise<void> {
    const existingCommission = await client.query<CommissionLedgerRow>(
      `SELECT id FROM public.wallet_ledger
       WHERE booking_id = $1 AND entry_type = 'commission_due'`,
      [booking.id],
    );
    if (existingCommission.rows[0]) {
      return;
    }

    const commissionResult = await client.query<CommissionRow>(
      `INSERT INTO public.wallet_ledger (
         provider_id, booking_id, entry_type, amount_pkr
       )
       SELECT $1, $2, 'commission_due',
              ROUND($3::numeric * category.commission_rate_pct / 100, 2)
       FROM public.service_categories AS category
       WHERE category.id = $4
       RETURNING amount_pkr`,
      [
        booking.provider_id,
        booking.id,
        booking.agreed_price_pkr,
        booking.category_id,
      ],
    );
    const commission = commissionResult.rows[0];
    if (!commission) {
      throw new NotFoundException('Booking service category was not found.');
    }

    await client.query(
      `UPDATE public.bookings
       SET platform_commission_pkr = $2
       WHERE id = $1`,
      [booking.id, commission.amount_pkr],
    );

    await this.addCommissionBalance(
      client,
      booking.provider_id,
      commission.amount_pkr,
      false,
    );
  }

  async getMyWallet(user: AuthenticatedUser) {
    this.assertProvider(user);
    const profileResult = await this.database.query<WalletProfileRow>(
      `SELECT profile.wallet_balance_pkr, profile.picked_customers_count,
              COALESCE(
                profile.commission_block_limit_pkr,
                settings.commission_block_limit_pkr
              ) AS commission_block_limit_pkr,
              COALESCE(
                profile.commission_block_limit_picked_count,
                settings.commission_block_limit_picked_count
              ) AS commission_block_limit_picked_count,
              profile.is_locked, profile.is_online
       FROM public.provider_profiles AS profile
       CROSS JOIN public.platform_commission_settings AS settings
       WHERE profile.user_id = $1 AND settings.id = 1`,
      [user.id],
    );
    const profile = profileResult.rows[0];
    if (!profile) {
      throw new NotFoundException('Provider wallet profile was not found.');
    }

    const ledgerResult = await this.database.query<LedgerEntryRow>(
      `SELECT id, booking_id, entry_type, amount_pkr, payment_reference,
              payment_method, created_at
       FROM public.wallet_ledger
       WHERE provider_id = $1
       ORDER BY created_at DESC, id DESC`,
      [user.id],
    );

    return {
      wallet_balance_pkr: Number(profile.wallet_balance_pkr),
      picked_customers_count: profile.picked_customers_count,
      commission_block_limit_pkr:
        profile.commission_block_limit_pkr === null
          ? null
          : Number(profile.commission_block_limit_pkr),
      commission_block_limit_picked_count:
        profile.commission_block_limit_picked_count,
      is_locked: profile.is_locked,
      is_online: profile.is_online,
      ledger: ledgerResult.rows.map((entry) => ({
        ...entry,
        amount_pkr: Number(entry.amount_pkr),
      })),
    };
  }

  async settle(user: AuthenticatedUser, payment: SettleWalletDto) {
    this.assertProvider(user);
    return this.settleProvider(user.id, payment);
  }

  async settleProvider(providerId: string, payment: SettleWalletDto) {
    return this.recordSettlement(providerId, payment, false);
  }

  async settleAndUnlockProvider(
    providerId: string,
    payment: SettleWalletDto,
  ) {
    return this.recordSettlement(providerId, payment, true);
  }

  private async recordSettlement(
    providerId: string,
    payment: SettleWalletDto,
    unlockAfter: boolean,
  ) {
    const paymentReference = payment.payment_reference.trim();
    if (!paymentReference) {
      throw new BadRequestException('Payment reference cannot be empty.');
    }

    return this.database.transaction(async (client) => {
      const profileResult = await client.query<WalletProfileRow>(
        `SELECT wallet_balance_pkr, picked_customers_count,
                commission_block_limit_pkr,
                commission_block_limit_picked_count, is_locked, is_online
         FROM public.provider_profiles
         WHERE user_id = $1
         FOR UPDATE`,
        [providerId],
      );
      const profile = profileResult.rows[0];
      if (!profile) {
        throw new NotFoundException('Provider wallet profile was not found.');
      }

      const previousSettlement = await client.query<SettlementReferenceRow>(
        `SELECT id FROM public.wallet_ledger
         WHERE provider_id = $1
           AND payment_method = $2
           AND payment_reference = $3
           AND entry_type = 'topup_settlement'`,
        [providerId, payment.payment_method, paymentReference],
      );
      if (previousSettlement.rows[0]) {
        throw new ConflictException('This payment reference was already settled.');
      }

      const updateResult = await client.query<WalletProfileRow>(
        `UPDATE public.provider_profiles
         SET wallet_balance_pkr = wallet_balance_pkr - $2::numeric,
             picked_customers_count = CASE
               WHEN $3::boolean THEN 0 ELSE picked_customers_count END,
             is_locked = CASE WHEN $3::boolean THEN FALSE ELSE is_locked END,
             is_online = CASE WHEN $3::boolean THEN FALSE ELSE is_online END,
             updated_at = NOW()
         WHERE user_id = $1
           AND wallet_balance_pkr >= $2::numeric
           AND (NOT $3::boolean OR wallet_balance_pkr = $2::numeric)
         RETURNING wallet_balance_pkr, picked_customers_count,
                   commission_block_limit_pkr,
                   commission_block_limit_picked_count, is_locked, is_online`,
        [providerId, payment.amount_pkr, unlockAfter],
      );
      const updatedProfile = updateResult.rows[0];
      if (!updatedProfile) {
        throw new BadRequestException(
          unlockAfter
            ? 'Settle the full outstanding commission before unlocking.'
            : 'Settlement amount exceeds the outstanding wallet balance.',
        );
      }

      const ledgerResult = await client.query<LedgerEntryRow>(
        `INSERT INTO public.wallet_ledger (
           provider_id, entry_type, amount_pkr, payment_reference, payment_method
         )
         VALUES ($1, 'topup_settlement', -$2::numeric, $3, $4)
         RETURNING id, booking_id, entry_type, amount_pkr, payment_reference,
                   payment_method, created_at`,
        [
          providerId,
          payment.amount_pkr,
          paymentReference,
          payment.payment_method,
        ],
      );
      const ledgerEntry = ledgerResult.rows[0];
      if (!ledgerEntry) {
        throw new Error('Wallet settlement insert returned no row.');
      }

      return {
        wallet_balance_pkr: Number(updatedProfile.wallet_balance_pkr),
        picked_customers_count: updatedProfile.picked_customers_count,
        commission_block_limit_pkr:
          updatedProfile.commission_block_limit_pkr === null
            ? null
            : Number(updatedProfile.commission_block_limit_pkr),
        commission_block_limit_picked_count:
          updatedProfile.commission_block_limit_picked_count,
        is_locked: updatedProfile.is_locked,
        is_online: updatedProfile.is_online,
        ledger_entry: {
          ...ledgerEntry,
          amount_pkr: Number(ledgerEntry.amount_pkr),
        },
      };
    });
  }

  private async addCommissionBalance(
    client: PoolClient,
    providerId: string,
    amountPkr: string,
    incrementPickedCount: boolean,
  ): Promise<void> {
    const result = await client.query<WalletProfileRow>(
      `UPDATE public.provider_profiles AS profile
       SET wallet_balance_pkr = profile.wallet_balance_pkr + $2::numeric,
           picked_customers_count = profile.picked_customers_count
             + CASE WHEN $3::boolean THEN 1 ELSE 0 END,
           is_locked = CASE
             WHEN (
               COALESCE(
                 profile.commission_block_limit_pkr,
                 settings.commission_block_limit_pkr
               ) IS NOT NULL
               AND profile.wallet_balance_pkr + $2::numeric >= COALESCE(
                 profile.commission_block_limit_pkr,
                 settings.commission_block_limit_pkr
               )
             )
             OR (
               COALESCE(
                 profile.commission_block_limit_picked_count,
                 settings.commission_block_limit_picked_count
               ) IS NOT NULL
               AND profile.picked_customers_count
                 + CASE WHEN $3::boolean THEN 1 ELSE 0 END >= COALESCE(
                   profile.commission_block_limit_picked_count,
                   settings.commission_block_limit_picked_count
                 )
             )
               THEN TRUE
             ELSE profile.is_locked
           END,
           is_online = CASE
             WHEN (
               COALESCE(
                 profile.commission_block_limit_pkr,
                 settings.commission_block_limit_pkr
               ) IS NOT NULL
               AND profile.wallet_balance_pkr + $2::numeric >= COALESCE(
                 profile.commission_block_limit_pkr,
                 settings.commission_block_limit_pkr
               )
             )
             OR (
               COALESCE(
                 profile.commission_block_limit_picked_count,
                 settings.commission_block_limit_picked_count
               ) IS NOT NULL
               AND profile.picked_customers_count
                 + CASE WHEN $3::boolean THEN 1 ELSE 0 END >= COALESCE(
                   profile.commission_block_limit_picked_count,
                   settings.commission_block_limit_picked_count
                 )
             )
               THEN FALSE
             ELSE profile.is_online
           END,
           updated_at = NOW()
       FROM public.platform_commission_settings AS settings
       WHERE profile.user_id = $1 AND settings.id = 1
       RETURNING profile.wallet_balance_pkr, profile.picked_customers_count,
                 profile.commission_block_limit_pkr,
                 profile.commission_block_limit_picked_count,
                 profile.is_locked, profile.is_online`,
      [providerId, amountPkr, incrementPickedCount],
    );
    if (!result.rows[0]) {
      throw new NotFoundException('Provider wallet profile was not found.');
    }
  }

  async waiveBookingCommission(bookingId: string) {
    return this.database.transaction(async (client) => {
      const commissionResult = await client.query<{
        id: string;
        provider_id: string;
        amount_pkr: string;
      }>(
        `SELECT id, provider_id, amount_pkr
         FROM public.wallet_ledger
         WHERE booking_id = $1 AND entry_type = 'commission_due'`,
        [bookingId],
      );
      const commission = commissionResult.rows[0];
      if (!commission) {
        throw new NotFoundException(
          'No commission charge was found for this booking.',
        );
      }

      const existingWaiver = await client.query<CommissionLedgerRow>(
        `SELECT id
         FROM public.wallet_ledger
         WHERE booking_id = $1 AND entry_type = 'adjustment'`,
        [bookingId],
      );
      if (existingWaiver.rows[0]) {
        throw new ConflictException(
          'Commission for this booking has already been waived.',
        );
      }

      await client.query(
        `INSERT INTO public.wallet_ledger (
           provider_id, booking_id, entry_type, amount_pkr, payment_reference
         )
         VALUES ($1, $2, 'adjustment', $3, 'admin_commission_waiver')`,
        [
          commission.provider_id,
          bookingId,
          -Math.abs(Number(commission.amount_pkr)),
        ],
      );

      await client.query(
        `UPDATE public.provider_profiles
         SET wallet_balance_pkr = GREATEST(0, wallet_balance_pkr - $2::numeric),
             updated_at = NOW()
         WHERE user_id = $1`,
        [commission.provider_id, commission.amount_pkr],
      );

      return {
        booking_id: bookingId,
        provider_id: commission.provider_id,
        waived_amount_pkr: Number(commission.amount_pkr),
      };
    });
  }

  private assertProvider(user: AuthenticatedUser): void {
    if (user.role !== AuthRole.Provider) {
      throw new ForbiddenException('This wallet is only available to providers.');
    }
  }
}
