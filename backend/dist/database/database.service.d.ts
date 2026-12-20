import { OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PoolClient, QueryConfigValues, QueryResult, QueryResultRow } from 'pg';
export declare class DatabaseService implements OnApplicationShutdown {
    private readonly logger;
    private readonly pool;
    constructor(configService: ConfigService);
    query<Row extends QueryResultRow = QueryResultRow, Values extends unknown[] = unknown[]>(text: string, values?: QueryConfigValues<Values>): Promise<QueryResult<Row>>;
    transaction<Result>(work: (client: PoolClient) => Promise<Result>): Promise<Result>;
    onApplicationShutdown(): Promise<void>;
}
