import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CreateReviewDto } from './dto/create-review.dto.js';
import { ReportReviewDto } from './dto/report-review.dto.js';
import { UpdateReviewDto } from './dto/update-review.dto.js';
import { ReviewsService } from './reviews.service.js';
export declare class ReviewsController {
    private readonly reviewsService;
    constructor(reviewsService: ReviewsService);
    create(user: AuthenticatedUser, request: CreateReviewDto): Promise<{
        review: {
            id: string;
            booking_id: string;
            provider_id: string;
            rating: number;
            review_text: string | null;
            is_verified: boolean;
            moderation_status: "active" | "hidden" | "reported";
            created_at: Date;
            updated_at: Date;
        };
        provider_rating: import("./rating-recalculator.js").ProviderRatingAggregate;
    }>;
    update(user: AuthenticatedUser, reviewId: string, request: UpdateReviewDto): Promise<{
        review: {
            id: string;
            booking_id: string;
            provider_id: string;
            rating: number;
            review_text: string | null;
            is_verified: boolean;
            moderation_status: "active" | "hidden" | "reported";
            created_at: Date;
            updated_at: Date;
        };
        provider_rating: import("./rating-recalculator.js").ProviderRatingAggregate;
    }>;
    remove(user: AuthenticatedUser, reviewId: string): Promise<{
        deleted: boolean;
        review_id: string;
        provider_rating: import("./rating-recalculator.js").ProviderRatingAggregate;
    }>;
    report(user: AuthenticatedUser, reviewId: string, request: ReportReviewDto): Promise<{
        id: string;
        moderation_status: string;
    }>;
}
