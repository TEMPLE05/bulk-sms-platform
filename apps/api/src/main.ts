import 'reflect-metadata';
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';

// Load the monorepo root .env (real environment variables win).
// Compiled to apps/api/dist/main.js, so the repo root is three levels up.
loadDotenv({ path: resolve(__dirname, '../../../.env') });

async function bootstrap() {
  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('./app.module');
  const { AppConfig } = await import('./config/config');
  const { setupApp } = await import('./setup-app');

  // rawBody is required to verify Paystack webhook signatures.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  setupApp(app);
  const port = app.get(AppConfig).env.PORT;
  await app.listen(port);
  console.warn(`API listening on http://localhost:${port}`);
}

void bootstrap();
