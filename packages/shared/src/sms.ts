export type SmsEncoding = 'GSM-7' | 'UCS-2';

// GSM 03.38 basic character set (each costs 1 septet).
const GSM_BASIC =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?' +
  '¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
// GSM 03.38 extension table (each costs 2 septets: ESC + char).
const GSM_EXTENDED = '\f^{}\\[~]|€';

const BASIC_SET = new Set(Array.from(GSM_BASIC));
const EXTENDED_SET = new Set(Array.from(GSM_EXTENDED));

export const SMS_LIMITS = {
  'GSM-7': { single: 160, multi: 153 },
  'UCS-2': { single: 70, multi: 67 },
} as const;

/** Maximum pages a single campaign message may use. */
export const MAX_SMS_PAGES = 10;

export interface SmsCount {
  encoding: SmsEncoding;
  /** Length in encoding units: septets for GSM-7, UTF-16 code units for UCS-2. */
  length: number;
  pages: number;
  /** Units available per page at the current page count (160/153 or 70/67). */
  perPage: number;
  /** Units left before another page is needed. */
  remaining: number;
}

export function isGsm7(text: string): boolean {
  for (const ch of text) {
    if (!BASIC_SET.has(ch) && !EXTENDED_SET.has(ch)) return false;
  }
  return true;
}

/**
 * Count SMS pages. GSM-7: 160 for one page, then 153 per page. Unicode (UCS-2): 70, then 67.
 * In multi-page messages a GSM escape pair or a UTF-16 surrogate pair is never split across
 * pages, so a page can hold one unit fewer than the nominal limit. We count exactly that way.
 */
export function countSms(text: string): SmsCount {
  const encoding: SmsEncoding = isGsm7(text) ? 'GSM-7' : 'UCS-2';
  // Unit cost of each character (code point) in this encoding.
  const costs: number[] = [];
  for (const ch of text) {
    costs.push(encoding === 'GSM-7' ? (EXTENDED_SET.has(ch) ? 2 : 1) : ch.length);
  }
  const length = costs.reduce((a, b) => a + b, 0);
  const limits = SMS_LIMITS[encoding];

  if (length === 0) return { encoding, length, pages: 0, perPage: limits.single, remaining: limits.single };
  if (length <= limits.single) {
    return { encoding, length, pages: 1, perPage: limits.single, remaining: limits.single - length };
  }

  let pages = 1;
  let used = 0;
  for (const cost of costs) {
    if (used + cost > limits.multi) {
      pages += 1;
      used = 0;
    }
    used += cost;
  }
  return { encoding, length, pages, perPage: limits.multi, remaining: limits.multi - used };
}
