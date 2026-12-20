export declare enum KycDecision {
    Approve = "approve",
    Reject = "reject"
}
export declare class ReviewKycDto {
    decision: KycDecision;
    admin_notes?: string;
}
