var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var DatabaseService_1;
import { Injectable, Logger, } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
let DatabaseService = DatabaseService_1 = class DatabaseService {
    logger = new Logger(DatabaseService_1.name);
    pool;
    constructor(configService) {
        const connectionString = configService.get('DATABASE_URL');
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
    query(text, values) {
        return this.pool.query(text, values);
    }
    async transaction(work) {
        const client = await this.pool.connect();
        try {
            await client.query('BEGIN');
            const result = await work(client);
            await client.query('COMMIT');
            return result;
        }
        catch (error) {
            try {
                await client.query('ROLLBACK');
            }
            catch (rollbackError) {
                const message = rollbackError instanceof Error
                    ? rollbackError.stack
                    : String(rollbackError);
                this.logger.error('Failed to roll back PostgreSQL transaction', message);
            }
            throw error;
        }
        finally {
            client.release();
        }
    }
    async onApplicationShutdown() {
        await this.pool.end();
    }
};
DatabaseService = DatabaseService_1 = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [ConfigService])
], DatabaseService);
export { DatabaseService };
//# sourceMappingURL=database.service.js.map