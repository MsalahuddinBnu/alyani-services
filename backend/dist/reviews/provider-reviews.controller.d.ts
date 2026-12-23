import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ListReviewsQueryDto } from './dto/list-reviews.dto.js';
import { ReviewsService } from './reviews.service.js';
export declare class ProviderReviewsController {
    private readonly reviewsService;
    constructor(reviewsService: ReviewsService);
    getSummary(user: AuthenticatedUser, query: ListReviewsQueryDto): Promise<{
        provider_id: string;
        full_name: string;
        city: string | null;
        is_verified: boolean;
        average_rating: number;
        total_reviews: number;
        rating_distribution: import("./rating-recalculator.js").RatingDistribution;
        reviews: Array<{
            id: string;
            booking_id: string;
            category_name: string;
            customer_label: string;
            rating: number;
            review_text: string | null;
            is_verified: boolean;
            moderation_status: "active" | "hidden" | "reported";
            created_at: Date;
            updated_at: Date;
        }>;
        pagination: {
            page: number;
            limit: number;
            total_items: number;
            total_pages: number;
        };
    }>;
}
