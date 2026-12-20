var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { BadRequestException, ForbiddenException, Injectable, NotFoundException, } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { AuthRole } from '../auth/auth.types.js';
let ProvidersService = class ProvidersService {
    database;
    constructor(database) {
        this.database = database;
    }
    async getMyStatus(user) {
        this.assertProvider(user);
        const [profileResult, categoryResult] = await Promise.all([
            this.database.query(`SELECT is_online, is_verified, is_locked,
                ST_Y(current_location::geometry) AS lat,
                ST_X(current_location::geometry) AS lng
         FROM public.provider_profiles
         WHERE user_id = $1`, [user.id]),
            this.database.query(`SELECT category_id AS id
         FROM public.provider_services
         WHERE provider_id = $1
         ORDER BY category_id ASC`, [user.id]),
        ]);
        const profile = profileResult.rows[0];
        if (!profile) {
            throw new NotFoundException('Provider profile was not found.');
        }
        return {
            is_online: profile.is_online,
            is_verified: profile.is_verified,
            is_locked: profile.is_locked,
            current_location: profile.lat === null || profile.lng === null
                ? null
                : { lat: Number(profile.lat), lng: Number(profile.lng) },
            category_ids: categoryResult.rows.map((category) => category.id),
        };
    }
    async updateStatus(user, update) {
        this.assertProvider(user);
        const hasLat = update.lat !== undefined;
        const hasLng = update.lng !== undefined;
        if (hasLat !== hasLng) {
            throw new BadRequestException('lat and lng must be provided together.');
        }
        if (update.is_online === undefined &&
            !hasLat &&
            !hasLng &&
            update.category_ids === undefined) {
            throw new BadRequestException('At least one provider status field is required.');
        }
        return this.database.transaction(async (client) => {
            const profileResult = await client.query(`SELECT is_locked FROM public.provider_profiles
         WHERE user_id = $1 FOR UPDATE`, [user.id]);
            const profile = profileResult.rows[0];
            if (!profile) {
                throw new NotFoundException('Provider profile was not found.');
            }
            if (update.is_online === true && profile.is_locked) {
                throw new ForbiddenException('Locked providers cannot go online.');
            }
            const categoryIds = update.category_ids;
            if (categoryIds !== undefined && categoryIds.length > 0) {
                const categories = await client.query(`SELECT id FROM public.service_categories
           WHERE id = ANY($1::int[]) AND is_active = TRUE`, [categoryIds]);
                if (categories.rowCount !== categoryIds.length) {
                    throw new BadRequestException('All category_ids must refer to active service categories.');
                }
            }
            const statusResult = await client.query(`UPDATE public.provider_profiles
         SET is_online = COALESCE($2, is_online),
             current_location = CASE
               WHEN $3::double precision IS NOT NULL
                 AND $4::double precision IS NOT NULL
               THEN ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography
               ELSE current_location
             END,
             updated_at = NOW()
         WHERE user_id = $1
         RETURNING is_online,
                   ST_Y(current_location::geometry) AS lat,
                   ST_X(current_location::geometry) AS lng`, [user.id, update.is_online ?? null, update.lat ?? null, update.lng ?? null]);
            const status = statusResult.rows[0];
            if (!status) {
                throw new NotFoundException('Provider profile was not found.');
            }
            if (categoryIds !== undefined) {
                await client.query('DELETE FROM public.provider_services WHERE provider_id = $1', [user.id]);
                if (categoryIds.length > 0) {
                    await client.query(`INSERT INTO public.provider_services (provider_id, category_id)
             SELECT $1, unnest($2::int[])
             ON CONFLICT (provider_id, category_id) DO NOTHING`, [user.id, categoryIds]);
                }
            }
            const selectedCategories = categoryIds ??
                (await client.query(`SELECT category_id AS id FROM public.provider_services
             WHERE provider_id = $1 ORDER BY category_id`, [user.id])).rows.map((row) => row.id);
            return {
                is_online: status.is_online,
                current_location: status.lat === null || status.lng === null
                    ? null
                    : { lat: Number(status.lat), lng: Number(status.lng) },
                category_ids: selectedCategories,
            };
        });
    }
    async findNearby(query) {
        const radiusKm = query.radius_km ?? 10;
        const result = await this.database.query(`SELECT pp.user_id,
              u.full_name,
              pp.rating_avg,
              pp.total_jobs,
              ST_Distance(
                pp.current_location,
                ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography
              ) / 1000 AS distance_km
       FROM public.provider_profiles AS pp
       JOIN public.users AS u ON u.id = pp.user_id
       JOIN public.provider_services AS ps ON ps.provider_id = pp.user_id
       JOIN public.service_categories AS sc ON sc.id = ps.category_id
       WHERE pp.is_online = TRUE
         AND pp.is_verified = TRUE
         AND pp.is_locked = FALSE
         AND u.is_active = TRUE
         AND sc.is_active = TRUE
         AND ps.category_id = $3
         AND pp.current_location IS NOT NULL
         AND ST_DWithin(
           pp.current_location,
           ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography,
           $4 * 1000
         )
       ORDER BY distance_km ASC, pp.rating_avg DESC`, [query.lat, query.lng, query.category_id, radiusKm]);
        return result.rows.map((provider) => ({
            ...provider,
            rating_avg: Number(provider.rating_avg),
            distance_km: Number(provider.distance_km),
        }));
    }
    assertProvider(user) {
        if (user.role !== AuthRole.Provider) {
            throw new ForbiddenException('This route is only available to providers.');
        }
    }
};
ProvidersService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DatabaseService])
], ProvidersService);
export { ProvidersService };
//# sourceMappingURL=providers.service.js.map