import {
  Injectable,
  Logger,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import type {
  PoolClient,
  QueryConfigValues,
  QueryResult,
  QueryResultRow,
} from 'pg';

@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool;

  constructor(configService: ConfigService) {
    const connectionString = configService.get<string>('DATABASE_URL');
    if (!connectionString) {
      throw new Error('DATABASE_URL is missing from the repository-root .env file.');
    }

    this.pool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
    });
    this.pool.on('error', (error) => {
      this.logger.error('Unexpected error from an idle PostgreSQL client', error.stack);
    });
  }

  query<
    Row extends QueryResultRow = QueryResultRow,
    Values extends unknown[] = unknown[],
  >(
    text: string,
    values?: QueryConfigValues<Values>,
  ): Promise<QueryResult<Row>> {
    return this.pool.query<Row, Values>(text, values);
  }

  async transaction<Result>(
    work: (client: PoolClient) => Promise<Result>,
  ): Promise<Result> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        const message =
          rollbackError instanceof Error
            ? rollbackError.stack
            : String(rollbackError);
        this.logger.error('Failed to roll back PostgreSQL transaction', message);
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
