import { Controller, Get } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';

interface HealthRow extends QueryResultRow {
  db_time: Date;
  categories_count: string;
}

@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  async getHealth(): Promise<{
    status: 'ok';
    db_time: Date;
    categories_count: number;
  }> {
    const result = await this.database.query<HealthRow>(
      'SELECT NOW() as db_time, count(*) as categories_count FROM service_categories;',
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Database health query returned no rows.');
    }

    return {
      status: 'ok',
      db_time: row.db_time,
      categories_count: Number(row.categories_count),
    };
  }
}
