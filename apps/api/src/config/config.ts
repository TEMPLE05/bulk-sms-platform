import { Global, Injectable, Module } from '@nestjs/common';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(4000),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().default('redis://localhost:6379'),
    APP_URL: z.url().default('http://localhost:3000'),
    API_URL: z.url().default('http://localhost:4000'),
    JWT_SECRET: z.string().min(1),
    PAYSTACK_SECRET_KEY: z.string().min(1),
    PAYSTACK_BASE_URL: z.url().default('https://api.paystack.co'),
    EMAIL_PROVIDER: z.enum(['console', 'resend', 'brevo']).default('console'),
    EMAIL_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().default('no-reply@example.com'),
    EMAIL_FROM_NAME: z.string().default('Bulk SMS'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    if (env.JWT_SECRET.length < 32 || env.JWT_SECRET === 'change-me') {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'use a random secret of 32+ chars in production',
      });
    }
    if (env.EMAIL_PROVIDER === 'console') {
      ctx.addIssue({
        code: 'custom',
        path: ['EMAIL_PROVIDER'],
        message: 'console email is for development only',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return parsed.data;
}

@Injectable()
export class AppConfig {
  readonly env: Env = loadEnv();

  get isProduction() {
    return this.env.NODE_ENV === 'production';
  }
}

@Global()
@Module({ providers: [AppConfig], exports: [AppConfig] })
export class ConfigModule {}
