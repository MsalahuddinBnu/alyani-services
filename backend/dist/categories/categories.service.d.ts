import { DatabaseService } from '../database/database.service.js';
export declare class CategoriesService {
    private readonly database;
    constructor(database: DatabaseService);
    findAll(): Promise<{
        base_visit_fee_pkr: number;
        id: number;
        slug: string;
        name_en: string;
        name_ur: string;
        pricing_mode: "fixed_visit" | "bidding";
        is_active: boolean;
    }[]>;
}
