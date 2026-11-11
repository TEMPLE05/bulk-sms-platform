import { describe, expect, it } from 'vitest';
import { detectNetwork, normalisePhone, parsePhone } from './phone';

describe('normalisePhone', () => {
  it.each([
    ['08031234567', '2348031234567'],
    ['8031234567', '2348031234567'],
    ['2348031234567', '2348031234567'],
    ['+2348031234567', '2348031234567'],
    ['+234 803 123 4567', '2348031234567'],
    ['+234 (0) 803-123-4567', '2348031234567'],
    ['23408031234567', '2348031234567'],
    ['002348031234567', '2348031234567'],
    ['0803.123.4567', '2348031234567'],
    ['  07061234567 ', '2347061234567'],
    ['09151234567', '2349151234567'],
  ])('normalises %s -> %s', (input, expected) => {
    expect(normalisePhone(input)).toBe(expected);
  });

  it.each([
    [''],
    ['abc'],
    ['0803123456'], // too short
    ['080312345678'], // too long
    ['01234567890'], // landline-style prefix
    ['06031234567'], // invalid leading digit
    ['08231234567'], // 082 is not a mobile range
    ['+44 7911 123456'], // foreign number
    ['0803123456a'],
  ])('rejects %j', (input) => {
    expect(normalisePhone(input)).toBeNull();
  });
});

describe('detectNetwork', () => {
  it.each([
    ['2348031234567', 'MTN'],
    ['2347031234567', 'MTN'],
    ['2349131234567', 'MTN'],
    ['2347025123456', 'MTN'], // longest prefix wins
    ['2348021234567', 'AIRTEL'],
    ['2347081234567', 'AIRTEL'],
    ['2349121234567', 'AIRTEL'],
    ['2348051234567', 'GLO'],
    ['2348151234567', 'GLO'],
    ['2349051234567', 'GLO'],
    ['2348091234567', 'NINE_MOBILE'],
    ['2348181234567', 'NINE_MOBILE'],
    ['2349091234567', 'NINE_MOBILE'],
  ])('%s is %s', (phone, network) => {
    expect(detectNetwork(phone)).toBe(network);
  });

  it('returns null for unknown prefixes and non-normalised input', () => {
    expect(detectNetwork('2347021234567')).toBeNull(); // 0702 is not one of the four networks
    expect(detectNetwork('08031234567')).toBeNull();
  });
});

describe('parsePhone', () => {
  it('normalises and detects in one step', () => {
    expect(parsePhone('0805 123 4567')).toEqual({ phone: '2348051234567', network: 'GLO' });
    expect(parsePhone('nope')).toBeNull();
  });
});
