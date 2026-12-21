import { CategoriesService } from './categories.service.js';
export declare class CategoriesController {
    private readonly categoriesService;
    constructor(categoriesService: CategoriesService);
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
