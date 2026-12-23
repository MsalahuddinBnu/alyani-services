export declare class CreateBookingDto {
    category_id: number;
    lat?: number | null;
    lng?: number | null;
    city?: string;
    address_text: string;
    description?: string;
    photo_urls?: string[];
    booking_details?: Record<string, unknown>;
    delivery_mode?: 'direct' | 'broadcast';
    target_provider_id?: string;
    offered_price_pkr: number;
}
