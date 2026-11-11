import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Paystack signs webhooks with HMAC-SHA512 of the raw request body using the secret key,
 * hex-encoded in the `x-paystack-signature` header. The raw bytes must be used: re-serialising
 * parsed JSON can change the bytes and break the check.
 */
export function verifyPaystackSignature(
  rawBody: Buffer | string,
  signature: string | string[] | undefined,
  secretKey: string,
): boolean {
  if (typeof signature !== 'string' || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  const expected = createHmac('sha512', secretKey).update(rawBody).digest();
  const received = Buffer.from(signature, 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function signPaystackPayload(rawBody: Buffer | string, secretKey: string): string {
  return createHmac('sha512', secretKey).update(rawBody).digest('hex');
}
