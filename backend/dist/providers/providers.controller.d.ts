import type { AuthenticatedUser } from '../auth/auth.types.js';
import { NearbyProvidersDto } from './dto/nearby-providers.dto.js';
import { UpdateProviderStatusDto } from './dto/update-provider-status.dto.js';
import { ProvidersService } from './providers.service.js';
export declare class ProvidersController {
    private readonly providersService;
    constructor(providersService: ProvidersService);
    updateStatus(user: AuthenticatedUser, update: UpdateProviderStatusDto): Promise<{
        is_online: boolean;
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
        current_location: {
            lat: number;
            lng: number;
        } | null;
        category_ids: number[];
    }>;
    findNearby(query: NearbyProvidersDto): Promise<{
        rating_avg: number;
        distance_km: number;
        user_id: string;
        full_name: string;
        total_jobs: number;
    }[]>;
}
