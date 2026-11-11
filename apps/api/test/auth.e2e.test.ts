import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ConsoleEmailProvider } from '../src/email/providers';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, tokenFromLastEmail } from './app';
import { resetDb } from './test-db';

let app: INestApplication;
let email: ConsoleEmailProvider;
let prisma: PrismaService;

const signupBody = {
  name: 'Chidi Okeke',
  email: 'Chidi@Example.com',
  phone: '0803 123 4567',
  password: 'correct-horse-1',
};

function sessionCookie(res: request.Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const session = cookies.find((c) => c.startsWith('bsms_session='));
  if (!session) throw new Error('no session cookie');
  return session.split(';')[0];
}

beforeAll(async () => {
  ({ app, email, prisma } = await createTestApp());
});
beforeEach(async () => {
  await resetDb(prisma);
  email.sent.length = 0;
});
afterAll(() => app.close());

describe('signup', () => {
  it('creates a user with a zero wallet, normalises input, sets an httpOnly session cookie and sends a verification email', async () => {
    const res = await request(app.getHttpServer()).post('/auth/signup').send(signupBody).expect(201);

    expect(res.body.user).toMatchObject({
      email: 'chidi@example.com',
      phone: '2348031234567',
      emailVerified: false,
      role: 'customer',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(String(res.headers['set-cookie'])).toMatch(/HttpOnly/i);

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: 'chidi@example.com' },
      include: { wallet: true },
    });
    expect(user.wallet?.balanceKobo).toBe(0n);
    expect(user.passwordHash).not.toContain('correct-horse');
    expect(email.sent).toHaveLength(1);
    expect(email.sent[0].text).toContain('http://localhost:3000/verify-email?token=');
  });

  it('rejects duplicate emails (case-insensitive)', async () => {
    await request(app.getHttpServer()).post('/auth/signup').send(signupBody).expect(201);
    await request(app.getHttpServer())
      .post('/auth/signup')
      .send({ ...signupBody, email: 'CHIDI@example.com' })
      .expect(409);
  });

  it('returns field errors for invalid input', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/signup')
      .send({ name: 'C', email: 'nope', phone: '12345', password: 'short' })
      .expect(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(['email', 'name', 'password', 'phone']);
  });
});

describe('login / me / logout', () => {
  beforeEach(async () => {
    await request(app.getHttpServer()).post('/auth/signup').send(signupBody).expect(201);
  });

  it('logs in and reads /auth/me with the cookie', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'chidi@example.com', password: signupBody.password })
      .expect(200);
    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', sessionCookie(res))
      .expect(200);
    expect(me.body.user.email).toBe('chidi@example.com');
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const a = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'chidi@example.com', password: 'wrong-password' })
      .expect(401);
    const b = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'wrong-password' })
      .expect(401);
    expect(a.body.message).toBe(b.body.message);
  });

  it('rejects /auth/me without a session or with a forged token', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
    await request(app.getHttpServer()).get('/auth/me').set('Authorization', 'Bearer not.a.jwt').expect(401);
  });

  it('clears the cookie on logout', async () => {
    const res = await request(app.getHttpServer()).post('/auth/logout').expect(200);
    expect(String(res.headers['set-cookie'])).toMatch(/bsms_session=;/);
  });
});

describe('email verification', () => {
  it('verifies with the emailed token, and the token is single-use', async () => {
    await request(app.getHttpServer()).post('/auth/signup').send(signupBody).expect(201);
    const token = tokenFromLastEmail(email);

    const res = await request(app.getHttpServer()).post('/auth/verify-email').send({ token }).expect(200);
    expect(res.body.user.emailVerified).toBe(true);
    await request(app.getHttpServer()).post('/auth/verify-email').send({ token }).expect(400);
  });

  it('rejects expired tokens', async () => {
    await request(app.getHttpServer()).post('/auth/signup').send(signupBody).expect(201);
    const token = tokenFromLastEmail(email);
    await prisma.authToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await request(app.getHttpServer()).post('/auth/verify-email').send({ token }).expect(400);
  });

  it('resending invalidates the previous link', async () => {
    const signup = await request(app.getHttpServer()).post('/auth/signup').send(signupBody).expect(201);
    const oldToken = tokenFromLastEmail(email);
    await request(app.getHttpServer())
      .post('/auth/resend-verification')
      .set('Cookie', sessionCookie(signup))
      .expect(200);
    const newToken = tokenFromLastEmail(email);

    await request(app.getHttpServer()).post('/auth/verify-email').send({ token: oldToken }).expect(400);
    await request(app.getHttpServer()).post('/auth/verify-email').send({ token: newToken }).expect(200);
  });
});

describe('password reset', () => {
  it('does not reveal whether an email exists', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'nobody@example.com' })
      .expect(200);
    expect(res.body.ok).toBe(true);
    expect(email.sent).toHaveLength(0);
  });

  it('resets the password, revokes old sessions and makes the token single-use', async () => {
    const signup = await request(app.getHttpServer()).post('/auth/signup').send(signupBody).expect(201);
    const oldCookie = sessionCookie(signup);

    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'chidi@example.com' })
      .expect(200);
    const token = tokenFromLastEmail(email);
    expect(email.sent.at(-1)?.text).toContain('/reset-password?token=');

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, password: 'brand-new-pass-2' })
      .expect(200);

    await request(app.getHttpServer()).get('/auth/me').set('Cookie', oldCookie).expect(401);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'chidi@example.com', password: signupBody.password })
      .expect(401);
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'chidi@example.com', password: 'brand-new-pass-2' })
      .expect(200);
    expect(login.body.user.emailVerified).toBe(true);
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, password: 'another-pass-3' })
      .expect(400);
  });
});
