import { TEST_DATABASE_URL } from './test-db';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.JWT_SECRET = 'test-jwt-secret-that-is-long-enough-123';
process.env.PAYSTACK_SECRET_KEY = 'sk_test_unit_tests_only';
process.env.EMAIL_PROVIDER = 'console';
process.env.APP_URL = 'http://localhost:3000';

// Expected errors (e.g. "amount mismatch") are asserted in tests; keep output readable.
import { Logger } from '@nestjs/common';
Logger.overrideLogger(false);
