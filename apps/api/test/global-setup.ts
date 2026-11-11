import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { TEST_DATABASE_URL } from './test-db';

/** Creates (if needed) and migrates the test database once before the suite. */
export default function setup() {
  const db = new URL(TEST_DATABASE_URL).pathname.slice(1);
  if (!db.endsWith('_test'))
    throw new Error(`TEST_DATABASE_URL must point at a *_test database, got "${db}"`);
  try {
    execSync('npx prisma migrate deploy', {
      cwd: resolve(__dirname, '..'),
      env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
      stdio: 'pipe',
    });
  } catch (err) {
    const out = (err as { stderr?: Buffer; stdout?: Buffer }).stderr?.toString() ?? '';
    throw new Error(
      `Could not migrate the test database at ${TEST_DATABASE_URL}. Is Postgres running (docker compose up -d)?\n${out}`,
    );
  }
}
