export interface NotificationContent {
    title_en: string;
    title_ur: string;
    body_en: string;
    body_ur: string;
    type?: NotificationType;
    event_key?: string;
    booking_id?: string | null;
    message_id?: string | null;
}
export type NotificationType = 'NEW_REQUEST' | 'BOOKING_ACCEPTED' | 'COUNTER_OFFER' | 'NEW_MESSAGE' | 'KYC_APPROVED' | 'KYC_REJECTED';
export interface UserNotification extends NotificationContent {
    id: string;
    user_id: string;
    type: NotificationType;
    title: string;
    body: string;
    message_id: string | null;
    read_at: Date | null;
    is_read: boolean;
    created_at: Date;
}
