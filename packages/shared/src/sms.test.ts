import { describe, expect, it } from 'vitest';
import { countSms, isGsm7 } from './sms';

describe('isGsm7', () => {
  it('accepts the basic and extended GSM sets', () => {
    expect(isGsm7('Hello @ £5 {ok} [x] €10 ~ ^ | \\')).toBe(true);
  });
  it('rejects characters outside GSM-7', () => {
    expect(isGsm7('Naira ₦')).toBe(false);
    expect(isGsm7('smile 😀')).toBe(false);
    expect(isGsm7('curly ’quote’')).toBe(false);
  });
});

describe('countSms (GSM-7)', () => {
  it('empty message is 0 pages', () => {
    expect(countSms('').pages).toBe(0);
  });
  it('160 chars is 1 page, 161 is 2', () => {
    expect(countSms('a'.repeat(160))).toMatchObject({ encoding: 'GSM-7', pages: 1, remaining: 0 });
    expect(countSms('a'.repeat(161))).toMatchObject({ pages: 2, perPage: 153 });
  });
  it('153 per page after the first', () => {
    expect(countSms('a'.repeat(306)).pages).toBe(2);
    expect(countSms('a'.repeat(307)).pages).toBe(3);
    expect(countSms('a'.repeat(459)).pages).toBe(3);
    expect(countSms('a'.repeat(460)).pages).toBe(4);
  });
  it('extended characters count as 2', () => {
    expect(countSms('€'.repeat(80))).toMatchObject({ length: 160, pages: 1 });
    expect(countSms('€'.repeat(81))).toMatchObject({ length: 162, pages: 2 });
  });
  it('never splits an escape pair across pages', () => {
    // 152 plain chars then an extended char: page 1 would need 154 units, so it moves to page 2.
    const text = 'a'.repeat(152) + '€' + 'a'.repeat(10);
    expect(countSms(text)).toMatchObject({ length: 164, pages: 2, remaining: 153 - 12 });
  });
});

describe('countSms (UCS-2)', () => {
  it('70 chars is 1 page, 71 is 2', () => {
    expect(countSms('₦'.repeat(70))).toMatchObject({ encoding: 'UCS-2', pages: 1, remaining: 0 });
    expect(countSms('₦'.repeat(71))).toMatchObject({ pages: 2, perPage: 67 });
  });
  it('67 per page after the first', () => {
    expect(countSms('₦'.repeat(134)).pages).toBe(2);
    expect(countSms('₦'.repeat(135)).pages).toBe(3);
  });
  it('one non-GSM char switches the whole message to UCS-2', () => {
    expect(countSms('a'.repeat(69) + '₦')).toMatchObject({ encoding: 'UCS-2', pages: 1 });
    expect(countSms('a'.repeat(70) + '₦')).toMatchObject({ encoding: 'UCS-2', pages: 2 });
  });
  it('emoji are 2 code units and never split', () => {
    expect(countSms('😀'.repeat(35))).toMatchObject({ length: 70, pages: 1 });
    // 66 + 2 would overflow the 67-unit page, so the emoji moves whole to page 2.
    const text = 'a'.repeat(66) + '😀' + 'a'.repeat(5);
    expect(countSms(text)).toMatchObject({ length: 73, pages: 2, remaining: 67 - 7 });
  });
});
