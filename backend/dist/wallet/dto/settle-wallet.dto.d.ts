export declare enum SettlementMethod {
    JazzCash = "jazzcash",
    EasyPaisa = "easypaisa"
}
export declare class SettleWalletDto {
    amount_pkr: number;
    payment_method: SettlementMethod;
    payment_reference: string;
}
