import type { PoolClient } from 'pg';
export interface RatingDistribution {
    '1': number;
    '2': number;
    '3': number;
    '4': number;
    '5': number;
}
export interface ProviderRatingAggregate {
    average_rating: number;
    total_reviews: number;
    rating_distribution: RatingDistribution;
}
export declare function normalizeRatingDistribution(raw: unknown): RatingDistribution;
export declare function maskCustomerDisplayName(fullName: string | null | undefined): string;
export declare function sanitizeReviewText(text: string | null | undefined): string | null;
export declare function recalculateProviderRating(client: PoolClient, providerId: string): Promise<ProviderRatingAggregate>;
