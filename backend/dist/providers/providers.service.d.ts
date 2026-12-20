import { DatabaseService } from '../database/database.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { NearbyProvidersDto } from './dto/nearby-providers.dto.js';
import type { UpdateProviderStatusDto } from './dto/update-provider-status.dto.js';
export declare class ProvidersService {
    private readonly database;
    constructor(database: DatabaseService);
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
    updateStatus(user: AuthenticatedUser, update: UpdateProviderStatusDto): Promise<{
        is_online: boolean;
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
    private assertProvider;
}
