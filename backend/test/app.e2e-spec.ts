import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { DatabaseService } from './../src/database/database.service.js';

describe('HealthController (e2e)', () => {
  let app: INestApplication<App>;
  let query: ReturnType<typeof vi.fn>;
  const dbTime = new Date('2026-12-20T00:00:00.000Z');

  beforeEach(async () => {
    query = vi.fn().mockResolvedValue({
      rows: [{ db_time: dbTime, categories_count: '5' }],
    });
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue({ query })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/health (GET) queries the database and returns the health payload', async () => {
    return request(app.getHttpServer())
      .get('/health')
      .expect(200)
      .expect({
        status: 'ok',
        db_time: dbTime.toISOString(),
        categories_count: 5,
      })
      .then(() => {
        expect(query).toHaveBeenCalledWith(
          'SELECT NOW() as db_time, count(*) as categories_count FROM service_categories;',
        );
      });
  });

  afterEach(async () => {
    await app.close();
  });
});
