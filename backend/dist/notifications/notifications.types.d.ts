export interface NotificationContent {
    title_en: string;
    title_ur: string;
    body_en: string;
    body_ur: string;
}
export interface UserNotification extends NotificationContent {
    id: string;
    user_id: string;
    is_read: boolean;
    created_at: Date;
}
