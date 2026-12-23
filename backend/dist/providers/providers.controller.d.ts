import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ListReviewsQueryDto } from '../reviews/dto/list-reviews.dto.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import { NearbyProvidersDto } from './dto/nearby-providers.dto.js';
import { UpdateProviderStatusDto } from './dto/update-provider-status.dto.js';
import { ProviderOnboardingDto } from './dto/provider-onboarding.dto.js';
import { ProvidersService } from './providers.service.js';
export declare class ProvidersController {
    private readonly providersService;
    private readonly reviewsService;
    constructor(providersService: ProvidersService, reviewsService: ReviewsService);
    completeOnboarding(user: AuthenticatedUser, onboarding: ProviderOnboardingDto): Promise<{
        onboarding_complete: boolean;
        is_verified: boolean;
        kyc: any;
    }>;
    updateStatus(user: AuthenticatedUser, update: UpdateProviderStatusDto): Promise<{
        is_online: boolean;
        city: string | null;
        current_location: {
            lat: number;
            lng: number;
        } | null;
        category_ids: number[];
    }>;
    getMyStatus(user: AuthenticatedUser): Promise<{
        is_online: boolean;
        is_verified: boolean;
        is_locked: boolean;
        onboarding_complete: boolean;
        city: string | null;
        portfolio_photo_urls: string[];
        current_location: {
            lat: number;
            lng: number;
        } | null;
        category_ids: number[];
    }>;
    findNearby(query: NearbyProvidersDto): Promise<{
        user_id: string;
        full_name: string;
        is_verified: boolean;
        is_online: boolean;
        city: string | null;
        rating_avg: number;
        average_rating: number;
        total_reviews: number;
        rating_distribution: import("../reviews/rating-recalculator.js").RatingDistribution;
        total_jobs: number;
        completed_jobs_count: number;
        portfolio_photo_urls: string[];
        distance_km: number | null;
    }[]>;
    getProviderReviews(providerId: string, query: ListReviewsQueryDto): Promise<{
        provider_id: string;
        full_name: string;
        city: string | null;
        is_verified: boolean;
        average_rating: number;
        total_reviews: number;
        rating_distribution: import("../reviews/rating-recalculator.js").RatingDistribution;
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
