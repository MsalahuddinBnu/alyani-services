import type { INestApplication } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createApp, getCorsOrigins } from '../src/create-app.js';

let appPromise: Promise<INestApplication> | undefined;

export default async function handler(req: Request, res: Response) {
  const origin = req.headers.origin;
  const allowedOrigins = getCorsOrigins();
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }

  if (req.method === 'OPTIONS') {
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type,Authorization,Accept',
    );
    res.status(204).end();
    return;
  }

  appPromise ??= createApp().then(async (app) => {
    await app.init();
    return app;
  });

  const app = await appPromise;
  const requestUrl = req.url ?? '/';
  const normalizedUrl = requestUrl.replace(/^\/api(?=\/|\?|$)/, '') || '/';
  req.url = normalizedUrl.startsWith('?') ? `/${normalizedUrl}` : normalizedUrl;
  return app.getHttpAdapter().getInstance()(req, res);
}
