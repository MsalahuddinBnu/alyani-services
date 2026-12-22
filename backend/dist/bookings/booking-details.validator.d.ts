export type BookingFormKind = 'construction' | 'repair' | 'events' | 'tutor' | 'accommodation' | 'general';
export declare function getBookingFormKind(categorySlug: string): BookingFormKind;
export declare function validateAndFormatBookingDetails(categorySlug: string, rawDetails: Record<string, unknown>): {
    sanitizedDetails: Record<string, string | number>;
    summaryDescription: string;
};
