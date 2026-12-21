import { Injectable } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';

interface ServiceCategoryRow extends QueryResultRow {
  id: number;
  slug: string;
  name_en: string;
  name_ur: string;
  pricing_mode: 'fixed_visit' | 'bidding';
  base_visit_fee_pkr: string;
  is_active: boolean;
}

@Injectable()
export class CategoriesService {
  constructor(private readonly database: DatabaseService) {}

  async findAll() {
    const result = await this.database.query<ServiceCategoryRow>(
      `SELECT id, slug, name_en, name_ur, pricing_mode, base_visit_fee_pkr,
              is_active
       FROM public.service_categories
       WHERE is_active = TRUE
       ORDER BY id ASC`,
    );
    return result.rows.map((category) => ({
      ...category,
      base_visit_fee_pkr: Number(category.base_visit_fee_pkr),
    }));
  }
}
