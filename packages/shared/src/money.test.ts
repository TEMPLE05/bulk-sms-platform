import { describe, expect, it } from 'vitest';
import { assertPositiveKobo, formatKobo, parseNairaToKobo } from './money';

describe('parseNairaToKobo', () => {
  it.each([
    ['1500', 150000],
    ['1,500', 150000],
    ['₦2,000.75', 200075],
    ['0.1', 10],
    ['19.99', 1999],
    ['  100 ', 10000],
  ])('%s -> %d kobo', (input, kobo) => {
    expect(parseNairaToKobo(input)).toBe(kobo);
  });
  it.each(['', 'abc', '1.234', '-5', '1e3', '1.'])('rejects %j', (input) => {
    expect(parseNairaToKobo(input)).toBeNull();
  });
});

describe('formatKobo', () => {
  it('formats kobo as naira', () => {
    expect(formatKobo(150050)).toBe('₦1,500.50');
    expect(formatKobo(5)).toBe('₦0.05');
    expect(formatKobo(-10000)).toBe('-₦100.00');
  });
});

describe('assertPositiveKobo', () => {
  it('rejects floats, zero and negatives', () => {
    expect(() => assertPositiveKobo(1.5)).toThrow(RangeError);
    expect(() => assertPositiveKobo(0)).toThrow(RangeError);
    expect(() => assertPositiveKobo(-1)).toThrow(RangeError);
    expect(() => assertPositiveKobo(100)).not.toThrow();
  });
});
