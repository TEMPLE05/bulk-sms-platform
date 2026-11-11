import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { EMAIL_PROVIDER } from '../src/email/email.provider';
import { ConsoleEmailProvider } from '../src/email/providers';
import {
  PaystackClient,
  PaystackInitializeInput,
  PaystackVerifiedTransaction,
} from '../src/payments/paystack.client';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup-app';

/** In-memory stand-in for Paystack. Tests set what `verify` returns per reference. */
export class FakePaystack {
  initialized: PaystackInitializeInput[] = [];
  verifications = new Map<string, PaystackVerifiedTransaction>();
  verifyCalls = 0;

  async initialize(input: PaystackInitializeInput) {
    this.initialized.push(input);
    return { authorizationUrl: `https://checkout.paystack.test/${input.reference}`, accessCode: 'ac_test' };
  }

  async verify(reference: string) {
    this.verifyCalls++;
    const v = this.verifications.get(reference);
    if (!v) throw new Error(`no fake verification for ${reference}`);
    return v;
  }
}

export async function createTestApp() {
  const email = new ConsoleEmailProvider();
  const paystack = new FakePaystack();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EMAIL_PROVIDER)
    .useValue(email)
    .overrideProvider(PaystackClient)
    .useValue(paystack)
    .compile();
  const app: INestApplication = moduleRef.createNestApplication({ rawBody: true });
  setupApp(app);
  await app.init();
  return { app, email, paystack, prisma: app.get(PrismaService) };
}

/** Pull the one-time token out of the most recent email's link. */
export function tokenFromLastEmail(email: ConsoleEmailProvider): string {
  const last = email.sent.at(-1);
  const match = last && /token=([A-Za-z0-9_-]+)/.exec(last.text);
  if (!match) throw new Error('no token link in last email');
  return decodeURIComponent(match[1]);
}
