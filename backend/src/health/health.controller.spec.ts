import { Test } from '@nestjs/testing';
import { DatabaseService } from '../database/database.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  const dbTime = new Date('2026-12-20T00:00:00.000Z');
  const query = vi.fn().mockResolvedValue({
    rows: [{ db_time: dbTime, categories_count: '5' }],
  });
  let controller: HealthController;

  beforeEach(async () => {
    query.mockClear();
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: DatabaseService, useValue: { query } }],
    }).compile();

    controller = moduleRef.get(HealthController);
  });

  it('returns the database time and numeric category count', async () => {
    await expect(controller.getHealth()).resolves.toEqual({
      status: 'ok',
      db_time: dbTime,
      categories_count: 5,
    });
    expect(query).toHaveBeenCalledWith(
      'SELECT NOW() as db_time, count(*) as categories_count FROM service_categories;',
    );
  });
});
