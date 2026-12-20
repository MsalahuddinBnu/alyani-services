import type { PoolClient } from 'pg';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import type { SettlementMethod, SettleWalletDto } from './dto/settle-wallet.dto.js';
export interface CompletedBooking {
    id: string;
    provider_id: string;
    category_id: number;
    agreed_price_pkr: string;
}
export declare class WalletService {
    private readonly database;
    constructor(database: DatabaseService);
    recordCompletedBooking(client: PoolClient, booking: CompletedBooking): Promise<void>;
    getMyWallet(user: AuthenticatedUser): Promise<{
        wallet_balance_pkr: number;
        credit_limit_pkr: number;
        is_locked: boolean;
        is_online: boolean;
        ledger: {
            amount_pkr: number;
            id: string;
            booking_id: string | null;
            entry_type: string;
            payment_reference: string | null;
            payment_method: SettlementMethod | null;
            created_at: Date;
        }[];
    }>;
    settle(user: AuthenticatedUser, payment: SettleWalletDto): Promise<{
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
            payment_method: SettlementMethod | null;
            created_at: Date;
        };
    }>;
    settleProvider(providerId: string, payment: SettleWalletDto): Promise<{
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
            payment_method: SettlementMethod | null;
            created_at: Date;
        };
    }>;
    private assertProvider;
}
