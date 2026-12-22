export interface NotificationContent {
    title_en: string;
    title_ur: string;
    body_en: string;
    body_ur: string;
    event_key?: string;
    booking_id?: string | null;
}
export interface UserNotification extends NotificationContent {
    id: string;
    user_id: string;
    is_read: boolean;
    created_at: Date;
}
