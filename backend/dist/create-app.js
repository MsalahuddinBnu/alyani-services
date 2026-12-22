import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
export const defaultCorsOrigins = [
    'https://alyani-services.vercel.app',
    'https://alyani-services-zwuh.vercel.app',
    'http://localhost:3000',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
    'http://localhost:3002',
];
export function getCorsOrigins() {
    const configuredOrigins = process.env.ALLOWED_ORIGINS
        ?.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    return configuredOrigins?.length
        ? Array.from(new Set([...defaultCorsOrigins, ...configuredOrigins]))
        : defaultCorsOrigins;
}
export async function createApp(corsOrigin = getCorsOrigins()) {
    const app = await NestFactory.create(AppModule);
    app.useGlobalPipes(new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
    }));
    app.enableCors({
        origin: corsOrigin,
        credentials: true,
        methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
        preflightContinue: false,
        optionsSuccessStatus: 204,
    });
    app.enableShutdownHooks();
    return app;
}
//# sourceMappingURL=create-app.js.map