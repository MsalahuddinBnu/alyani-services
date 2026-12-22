export declare const defaultCorsOrigins: string[];
export declare function getCorsOrigins(): string[];
export declare function createApp(corsOrigin?: string | string[]): Promise<import("@nestjs/common").INestApplication<any>>;
