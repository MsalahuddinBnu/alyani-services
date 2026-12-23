import type { AuthenticatedUser } from '../auth/auth.types.js';
import { NearbyProvidersDto } from './dto/nearby-providers.dto.js';
import { UpdateProviderStatusDto } from './dto/update-provider-status.dto.js';
import { ProviderOnboardingDto } from './dto/provider-onboarding.dto.js';
import { ProvidersService } from './providers.service.js';
export declare class ProvidersController {
    private readonly providersService;
    constructor(providersService: ProvidersService);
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
        total_jobs: number;
        completed_jobs_count: number;
        portfolio_photo_urls: string[];
        distance_km: number | null;
    }[]>;
}
