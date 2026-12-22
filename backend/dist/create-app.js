import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
const defaultCorsOrigins = [
    'https://alyani-services.vercel.app',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
    'http://localhost:3002',
];
function getCorsOrigins() {
    const configuredOrigins = process.env.ALLOWED_ORIGINS
        ?.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    return configuredOrigins?.length ? configuredOrigins : defaultCorsOrigins;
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
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    });
    app.enableShutdownHooks();
    return app;
}
//# sourceMappingURL=create-app.js.map