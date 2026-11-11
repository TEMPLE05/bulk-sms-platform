import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDb } from '../../test/test-db';
import { PrismaService } from '../prisma/prisma.service';
import { InsufficientBalanceError, WalletService } from './wallet.service';

// Runs against the real test database: row locking can't be meaningfully mocked.
const prisma = new PrismaService();
const wallet = new WalletService(prisma);

async function makeUser(balanceKobo = 0) {
  const user = await prisma.user.create({
    data: {
      name: 'Ada',
      email: `ada-${Math.random().toString(36).slice(2)}@example.com`,
      phone: '2348031234567',
      passwordHash: 'x',
      wallet: { create: { balanceKobo: BigInt(balanceKobo) } },
    },
  });
  return user.id;
}

async function pendingTopup(userId: string, amountKobo: number, reference = `topup-${Math.random()}`) {
  await prisma.transaction.create({
    data: { userId, type: 'topup', status: 'pending', amountKobo: BigInt(amountKobo), reference },
  });
  return reference;
}

beforeEach(() => resetDb(prisma));
afterAll(() => prisma.$disconnect());

describe('WalletService.completeTopup (credit)', () => {
  it('credits a pending top-up and records the balance after', async () => {
    const userId = await makeUser(1_000);
    const ref = await pendingTopup(userId, 50_000);

    const result = await wallet.completeTopup(ref, 50_000);

    expect(result.status).toBe('credited');
    expect(result.transaction.status).toBe('success');
    expect(result.transaction.balanceAfterKobo).toBe(51_000n);
    expect(await wallet.getBalanceKobo(userId)).toBe(51_000);
  });

  it('is idempotent: crediting the same reference twice credits once', async () => {
    const userId = await makeUser();
    const ref = await pendingTopup(userId, 20_000);

    expect((await wallet.completeTopup(ref, 20_000)).status).toBe('credited');
    expect((await wallet.completeTopup(ref, 20_000)).status).toBe('already_credited');
    expect(await wallet.getBalanceKobo(userId)).toBe(20_000);
  });

  it('credits once when the same webhook is processed concurrently', async () => {
    const userId = await makeUser();
    const ref = await pendingTopup(userId, 30_000);

    const results = await Promise.all(Array.from({ length: 8 }, () => wallet.completeTopup(ref, 30_000)));

    expect(results.filter((r) => r.status === 'credited')).toHaveLength(1);
    expect(await wallet.getBalanceKobo(userId)).toBe(30_000);
  });

  it('does not credit when the verified amount differs, and marks it failed', async () => {
    const userId = await makeUser();
    const ref = await pendingTopup(userId, 50_000);

    const result = await wallet.completeTopup(ref, 5_000);

    expect(result.status).toBe('amount_mismatch');
    expect(result.transaction.status).toBe('failed');
    expect(await wallet.getBalanceKobo(userId)).toBe(0);
  });

  it('rejects unknown references', async () => {
    await expect(wallet.completeTopup('topup-missing', 100)).rejects.toThrow(/No top-up/);
  });
});

describe('WalletService.debit', () => {
  it('debits and records a success transaction', async () => {
    const userId = await makeUser(10_000);

    const { transaction, alreadyApplied } = await wallet.debit({
      userId,
      amountKobo: 4_000,
      reference: 'debit:c1',
      description: 'Campaign c1',
    });

    expect(alreadyApplied).toBe(false);
    expect(transaction).toMatchObject({
      type: 'debit',
      status: 'success',
      amountKobo: 4_000n,
      balanceAfterKobo: 6_000n,
    });
    expect(await wallet.getBalanceKobo(userId)).toBe(6_000);
  });

  it('allows debiting the exact balance to zero', async () => {
    const userId = await makeUser(5_000);
    await wallet.debit({ userId, amountKobo: 5_000, reference: 'debit:exact' });
    expect(await wallet.getBalanceKobo(userId)).toBe(0);
  });

  it('throws InsufficientBalanceError and changes nothing when funds are short', async () => {
    const userId = await makeUser(999);

    await expect(wallet.debit({ userId, amountKobo: 1_000, reference: 'debit:big' })).rejects.toBeInstanceOf(
      InsufficientBalanceError,
    );
    expect(await wallet.getBalanceKobo(userId)).toBe(999);
    expect(await prisma.transaction.count()).toBe(0);
  });

  it('is idempotent on reference', async () => {
    const userId = await makeUser(10_000);
    await wallet.debit({ userId, amountKobo: 3_000, reference: 'debit:c2' });
    const again = await wallet.debit({ userId, amountKobo: 3_000, reference: 'debit:c2' });

    expect(again.alreadyApplied).toBe(true);
    expect(await wallet.getBalanceKobo(userId)).toBe(7_000);
  });

  it('refuses to reuse a reference for a different amount', async () => {
    const userId = await makeUser(10_000);
    await wallet.debit({ userId, amountKobo: 3_000, reference: 'debit:c3' });
    await expect(wallet.debit({ userId, amountKobo: 4_000, reference: 'debit:c3' })).rejects.toThrow(
      /already used/,
    );
  });

  it('never overdraws under concurrent debits', async () => {
    const userId = await makeUser(10_000);

    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        wallet.debit({ userId, amountKobo: 3_000, reference: `debit:race-${i}` }),
      ),
    );

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(rejected).toHaveLength(7);
    rejected.forEach((r) => expect(r.reason).toBeInstanceOf(InsufficientBalanceError));
    expect(await wallet.getBalanceKobo(userId)).toBe(1_000);
  });

  it.each([0, -100, 1.5, Number.NaN])('rejects invalid amount %s', async (amountKobo) => {
    const userId = await makeUser(10_000);
    await expect(wallet.debit({ userId, amountKobo, reference: `debit:bad-${amountKobo}` })).rejects.toThrow(
      RangeError,
    );
  });

  it('joins a caller transaction and rolls back with it', async () => {
    const userId = await makeUser(10_000);

    await expect(
      prisma.$transaction(async (tx) => {
        await wallet.debit({ userId, amountKobo: 2_000, reference: 'debit:rollback' }, tx);
        throw new Error('campaign creation failed');
      }),
    ).rejects.toThrow('campaign creation failed');

    expect(await wallet.getBalanceKobo(userId)).toBe(10_000);
    expect(await prisma.transaction.count()).toBe(0);
  });
});

describe('WalletService.refund', () => {
  it('credits the wallet back and is idempotent', async () => {
    const userId = await makeUser(10_000);
    await wallet.debit({ userId, amountKobo: 6_000, reference: 'debit:c4' });

    const first = await wallet.refund({
      userId,
      amountKobo: 2_500,
      reference: 'refund:c4',
      campaignId: undefined,
    });
    const second = await wallet.refund({ userId, amountKobo: 2_500, reference: 'refund:c4' });

    expect(first.alreadyApplied).toBe(false);
    expect(first.transaction).toMatchObject({ type: 'refund', status: 'success', balanceAfterKobo: 6_500n });
    expect(second.alreadyApplied).toBe(true);
    expect(await wallet.getBalanceKobo(userId)).toBe(6_500);
  });

  it('fails for a user with no wallet', async () => {
    await expect(wallet.refund({ userId: 'nope', amountKobo: 100, reference: 'refund:x' })).rejects.toThrow(
      /Wallet not found/,
    );
  });
});

describe('WalletService.listTransactions', () => {
  it('pages newest first and only returns the user’s own entries', async () => {
    const userId = await makeUser(10_000);
    const other = await makeUser(10_000);
    for (let i = 0; i < 3; i++) await wallet.debit({ userId, amountKobo: 100, reference: `debit:l${i}` });
    await wallet.debit({ userId: other, amountKobo: 100, reference: 'debit:other' });

    const page = await wallet.listTransactions(userId, 1, 2);

    expect(page.total).toBe(3);
    expect(page.items).toHaveLength(2);
    expect(page.items[0].reference).toBe('debit:l2');
    expect(page.items[0].amountKobo).toBe(100);
  });
});
