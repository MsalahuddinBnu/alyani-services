declare class PushSubscriptionKeysDto {
    p256dh: string;
    auth: string;
}
export declare class PushSubscribeDto {
    endpoint: string;
    keys: PushSubscriptionKeysDto;
}
export {};
