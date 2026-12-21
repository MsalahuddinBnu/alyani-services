import type { AuthenticatedUser } from '../auth/auth.types.js';
import { SettleWalletDto } from './dto/settle-wallet.dto.js';
import { WalletService } from './wallet.service.js';
export declare class WalletController {
    private readonly walletService;
    constructor(walletService: WalletService);
    getMyWallet(user: AuthenticatedUser): Promise<{
        wallet_balance_pkr: number;
        picked_customers_count: number;
        commission_block_limit_pkr: number | null;
        commission_block_limit_picked_count: number | null;
        is_locked: boolean;
        is_online: boolean;
        ledger: {
            amount_pkr: number;
            id: string;
            booking_id: string | null;
            entry_type: string;
            payment_reference: string | null;
            payment_method: import("./dto/settle-wallet.dto.js").SettlementMethod | null;
            created_at: Date;
        }[];
    }>;
    settle(user: AuthenticatedUser, payment: SettleWalletDto): Promise<{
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
            payment_method: import("./dto/settle-wallet.dto.js").SettlementMethod | null;
            created_at: Date;
        };
    }>;
}
