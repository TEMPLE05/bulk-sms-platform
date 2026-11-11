import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { signPaystackPayload, verifyPaystackSignature } from './paystack-signature';

const secret = 'sk_test_abc123';
const body = Buffer.from('{"event":"charge.success","data":{"reference":"topup-1","amount":50000}}');
const goodSig = createHmac('sha512', secret).update(body).digest('hex');

describe('verifyPaystackSignature', () => {
  it('accepts an HMAC-SHA512 hex signature of the raw body', () => {
    expect(verifyPaystackSignature(body, goodSig, secret)).toBe(true);
    expect(verifyPaystackSignature(body.toString(), goodSig.toUpperCase(), secret)).toBe(true);
    expect(signPaystackPayload(body, secret)).toBe(goodSig);
  });

  it('rejects a missing or malformed signature', () => {
    expect(verifyPaystackSignature(body, undefined, secret)).toBe(false);
    expect(verifyPaystackSignature(body, '', secret)).toBe(false);
    expect(verifyPaystackSignature(body, 'not-hex', secret)).toBe(false);
    expect(verifyPaystackSignature(body, goodSig.slice(0, 64), secret)).toBe(false);
    expect(verifyPaystackSignature(body, [goodSig], secret)).toBe(false);
  });

  it('rejects a signature made with a different secret', () => {
    const forged = createHmac('sha512', 'sk_test_other').update(body).digest('hex');
    expect(verifyPaystackSignature(body, forged, secret)).toBe(false);
  });

  it('rejects when the body was changed, even only in whitespace', () => {
    const tampered = Buffer.from(body.toString().replace('50000', '5000000'));
    expect(verifyPaystackSignature(tampered, goodSig, secret)).toBe(false);
    const reformatted = Buffer.from(JSON.stringify(JSON.parse(body.toString()), null, 1));
    expect(verifyPaystackSignature(reformatted, goodSig, secret)).toBe(false);
  });
});
