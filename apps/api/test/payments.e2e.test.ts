import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ConsoleEmailProvider } from '../src/email/providers';
import { signPaystackPayload } from '../src/payments/paystack-signature';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, FakePaystack, tokenFromLastEmail } from './app';
import { resetDb } from './test-db';

const SECRET = 'sk_test_unit_tests_only';

let app: INestApplication;
let email: ConsoleEmailProvider;
let paystack: FakePaystack;
let prisma: PrismaService;

async function signupAndVerify(verify = true) {
  const res = await request(app.getHttpServer())
    .post('/auth/signup')
    .send({ name: 'Ngozi', email: 'ngozi@example.com', phone: '08051234567', password: 'pass-word-123' })
    .expect(201);
  const cookie = ([] as string[]).concat(res.headers['set-cookie'])[0].split(';')[0];
  if (verify) {
    await request(app.getHttpServer())
      .post('/auth/verify-email')
      .send({ token: tokenFromLastEmail(email) })
      .expect(200);
  }
  return cookie;
}

function sendWebhook(payload: object, signature?: string) {
  const raw = JSON.stringify(payload);
  return request(app.getHttpServer())
    .post('/webhooks/paystack')
    .set('Content-Type', 'application/json')
    .set('x-paystack-signature', signature ?? signPaystackPayload(raw, SECRET))
    .send(raw);
}

function chargeSuccess(reference: string, amount: number) {
  return { event: 'charge.success', data: { reference, amount, currency: 'NGN', status: 'success' } };
}

async function startTopup(cookie: string, amountKobo: number) {
  const res = await request(app.getHttpServer())
    .post('/payments/paystack/initialize')
    .set('Cookie', cookie)
    .send({ amountKobo })
    .expect(201);
  return res.body as { reference: string; authorizationUrl: string };
}

async function balance(cookie: string) {
  const res = await request(app.getHttpServer()).get('/wallet').set('Cookie', cookie).expect(200);
  return res.body.balanceKobo as number;
}

beforeAll(async () => {
  ({ app, email, paystack, prisma } = await createTestApp());
});
beforeEach(async () => {
  await resetDb(prisma);
  email.sent.length = 0;
  paystack.initialized.length = 0;
  paystack.verifications.clear();
  paystack.verifyCalls = 0;
});
afterAll(() => app.close());

describe('initialize top-up', () => {
  it('requires a verified email', async () => {
    const cookie = await signupAndVerify(false);
    await request(app.getHttpServer())
      .post('/payments/paystack/initialize')
      .set('Cookie', cookie)
      .send({ amountKobo: 50_000 })
      .expect(403);
  });

  it('validates the amount', async () => {
    const cookie = await signupAndVerify();
    for (const amountKobo of [5_000, 100.5, '50000', -1]) {
      await request(app.getHttpServer())
        .post('/payments/paystack/initialize')
        .set('Cookie', cookie)
        .send({ amountKobo })
        .expect(400);
    }
  });

  it('creates a pending transaction and a Paystack checkout without crediting', async () => {
    const cookie = await signupAndVerify();
    const { reference, authorizationUrl } = await startTopup(cookie, 50_000);

    expect(reference).toMatch(/^topup-[0-9a-f]{24}$/);
    expect(authorizationUrl).toContain(reference);
    expect(paystack.initialized[0]).toMatchObject({
      email: 'ngozi@example.com',
      amountKobo: 50_000,
      reference,
      callbackUrl: 'http://localhost:3000/wallet/callback',
    });
    const status = await request(app.getHttpServer())
      .get(`/payments/topups/${reference}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(status.body).toMatchObject({ status: 'pending', amountKobo: 50_000 });
    expect(await balance(cookie)).toBe(0);
  });
});

describe('Paystack webhook', () => {
  it('rejects a missing or bad signature without touching the wallet', async () => {
    const cookie = await signupAndVerify();
    const { reference } = await startTopup(cookie, 50_000);
    paystack.verifications.set(reference, {
      id: 1,
      status: 'success',
      reference,
      amount: 50_000,
      currency: 'NGN',
    });

    await sendWebhook(chargeSuccess(reference, 50_000), 'f'.repeat(128)).expect(401);
    await request(app.getHttpServer())
      .post('/webhooks/paystack')
      .send(chargeSuccess(reference, 50_000))
      .expect(401);

    expect(paystack.verifyCalls).toBe(0);
    expect(await balance(cookie)).toBe(0);
  });

  it('credits after a valid signature AND a successful verify call, exactly once', async () => {
    const cookie = await signupAndVerify();
    const { reference } = await startTopup(cookie, 50_000);
    paystack.verifications.set(reference, {
      id: 99,
      status: 'success',
      reference,
      amount: 50_000,
      currency: 'NGN',
      channel: 'card',
    });

    await sendWebhook(chargeSuccess(reference, 50_000)).expect(200);
    await sendWebhook(chargeSuccess(reference, 50_000)).expect(200); // Paystack retry

    expect(await balance(cookie)).toBe(50_000);
    const list = await request(app.getHttpServer())
      .get('/wallet/transactions')
      .set('Cookie', cookie)
      .expect(200);
    expect(list.body.total).toBe(1);
    expect(list.body.items[0]).toMatchObject({
      type: 'topup',
      status: 'success',
      amountKobo: 50_000,
      balanceAfterKobo: 50_000,
    });
  });

  it('trusts the verify endpoint, not the webhook body', async () => {
    const cookie = await signupAndVerify();
    const { reference } = await startTopup(cookie, 50_000);
    // Webhook claims a large amount; Paystack says the charge is not successful.
    paystack.verifications.set(reference, {
      id: 1,
      status: 'abandoned',
      reference,
      amount: 50_000,
      currency: 'NGN',
    });

    await sendWebhook(chargeSuccess(reference, 9_999_999)).expect(200);

    expect(await balance(cookie)).toBe(0);
  });

  it('does not credit when the verified amount differs from what was initialised', async () => {
    const cookie = await signupAndVerify();
    const { reference } = await startTopup(cookie, 50_000);
    paystack.verifications.set(reference, {
      id: 1,
      status: 'success',
      reference,
      amount: 10_000,
      currency: 'NGN',
    });

    await sendWebhook(chargeSuccess(reference, 10_000)).expect(200);

    expect(await balance(cookie)).toBe(0);
    const tx = await prisma.transaction.findUniqueOrThrow({ where: { reference } });
    expect(tx.status).toBe('failed');
    expect(tx.description).toMatch(/Amount mismatch/);
  });

  it('ignores unknown references and other events', async () => {
    await signupAndVerify();
    await sendWebhook(chargeSuccess('topup-unknown', 50_000)).expect(200);
    await sendWebhook({ event: 'transfer.success', data: { reference: 'x' } }).expect(200);
    expect(paystack.verifyCalls).toBe(0);
  });

  it('returns an error when verify fails so Paystack retries later', async () => {
    const cookie = await signupAndVerify();
    const { reference } = await startTopup(cookie, 50_000);
    // No fake verification set: verify() throws.
    await sendWebhook(chargeSuccess(reference, 50_000)).expect(500);
    expect(await balance(cookie)).toBe(0);
  });
});

describe('transaction history', () => {
  it('requires a session', async () => {
    await request(app.getHttpServer()).get('/wallet/transactions').expect(401);
  });

  it("does not show another user's top-up", async () => {
    const cookie = await signupAndVerify();
    const { reference } = await startTopup(cookie, 50_000);
    const other = await request(app.getHttpServer())
      .post('/auth/signup')
      .send({ name: 'Other', email: 'other@example.com', phone: '08091234567', password: 'pass-word-123' })
      .expect(201);
    const otherCookie = ([] as string[]).concat(other.headers['set-cookie'])[0].split(';')[0];
    await request(app.getHttpServer())
      .get(`/payments/topups/${reference}`)
      .set('Cookie', otherCookie)
      .expect(404);
  });
});
