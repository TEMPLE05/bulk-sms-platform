import { PrismaClient } from '@prisma/client';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://sms:sms@localhost:5432/bulksms_test';

/** Wipe every table between tests. Refuses to run against anything but a *_test database. */
export async function resetDb(prisma: PrismaClient) {
  const db = new URL(TEST_DATABASE_URL).pathname.slice(1);
  if (!db.endsWith('_test')) throw new Error(`Refusing to truncate non-test database "${db}"`);
  await prisma.$executeRawUnsafe(
    'TRUNCATE users, wallets, transactions, sender_ids, phonebooks, contacts, campaigns, messages, pricing, api_keys, auth_tokens CASCADE',
  );
}
