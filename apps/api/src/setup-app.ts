import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { AppConfig } from './config/config';

/** Shared HTTP setup used by main.ts and the e2e tests. */
export function setupApp(app: INestApplication) {
  const config = app.get(AppConfig);
  app.use(cookieParser());
  app.enableCors({ origin: config.env.APP_URL, credentials: true });
  app.enableShutdownHooks();
}
