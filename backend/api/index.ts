import type { INestApplication } from '@nestjs/common';
import type { Request, Response } from 'express';
import { createApp } from '../src/create-app.js';

let appPromise: Promise<INestApplication> | undefined;

export default async function handler(req: Request, res: Response) {
  appPromise ??= createApp('*').then(async (app) => {
    await app.init();
    return app;
  });

  const app = await appPromise;
  const requestUrl = req.url ?? '/';
  const normalizedUrl = requestUrl.replace(/^\/api(?=\/|\?|$)/, '') || '/';
  req.url = normalizedUrl.startsWith('?') ? `/${normalizedUrl}` : normalizedUrl;
  return app.getHttpAdapter().getInstance()(req, res);
}
