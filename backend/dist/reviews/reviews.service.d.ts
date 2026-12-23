import type { AuthenticatedUser } from '../auth/auth.types.js';
import { DatabaseService } from '../database/database.service.js';
import type { CreateReviewDto } from './dto/create-review.dto.js';
import type { ListReviewsQueryDto } from './dto/list-reviews.dto.js';
import type { UpdateReviewDto } from './dto/update-review.dto.js';
import type { ProviderRatingAggregate, RatingDistribution } from './rating-recalculator.js';
export declare class ReviewsService {
    private readonly database;
    constructor(database: DatabaseService);
    create(user: AuthenticatedUser, dto: CreateReviewDto): Promise<{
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
        provider_rating: ProviderRatingAggregate;
    }>;
    update(user: AuthenticatedUser, reviewId: string, dto: UpdateReviewDto): Promise<{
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
        provider_rating: ProviderRatingAggregate;
    }>;
    remove(user: AuthenticatedUser, reviewId: string): Promise<{
        deleted: boolean;
        review_id: string;
        provider_rating: ProviderRatingAggregate;
    }>;
    reportReview(user: AuthenticatedUser, reviewId: string, reason?: string): Promise<{
        id: string;
        moderation_status: string;
    }>;
    getProviderSummary(user: AuthenticatedUser, query: ListReviewsQueryDto): Promise<{
        provider_id: string;
        full_name: string;
        city: string | null;
        is_verified: boolean;
        average_rating: number;
        total_reviews: number;
        rating_distribution: RatingDistribution;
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
    getPublicProviderReviews(providerId: string, query?: ListReviewsQueryDto): Promise<{
        provider_id: string;
        full_name: string;
        city: string | null;
        is_verified: boolean;
        average_rating: number;
        total_reviews: number;
        rating_distribution: RatingDistribution;
        reviews: Array<{
            id: string;
            booking_id: string;
            category_name: string;
            customer_label: string;
            rating: number;
            review_text: string | null;
            is_verified: boolean;
            moderation_status: 'active' | 'hidden' | 'reported';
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
    private toCustomerOwnedReview;
}
