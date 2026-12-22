import { DatabaseService } from '../database/database.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { NearbyProvidersDto } from './dto/nearby-providers.dto.js';
import type { UpdateProviderStatusDto } from './dto/update-provider-status.dto.js';
import type { ProviderOnboardingDto } from './dto/provider-onboarding.dto.js';
import { NotificationsService } from '../notifications/notifications.service.js';
export declare class ProvidersService {
    private readonly database;
    private readonly notifications;
    constructor(database: DatabaseService, notifications: NotificationsService);
    getMyStatus(user: AuthenticatedUser): Promise<{
        is_online: boolean;
        is_verified: boolean;
        is_locked: boolean;
        onboarding_complete: boolean;
        city: string | null;
        current_location: {
            lat: number;
            lng: number;
        } | null;
        category_ids: number[];
    }>;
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
    findNearby(query: NearbyProvidersDto): Promise<{
        rating_avg: number;
        distance_km: number | null;
        user_id: string;
        full_name: string;
        total_jobs: number;
    }[]>;
    private assertProvider;
}
