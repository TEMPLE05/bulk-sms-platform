/** All money is integer kobo (₦1 = 100 kobo). Never use floats for money. */

export const KOBO_PER_NAIRA = 100;

/** Minimum and maximum single wallet top-up, in kobo. */
export const MIN_TOPUP_KOBO = 100 * KOBO_PER_NAIRA; // ₦100
export const MAX_TOPUP_KOBO = 10_000_000 * KOBO_PER_NAIRA; // ₦10,000,000

export function isKobo(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function assertPositiveKobo(value: unknown, label = 'amount'): asserts value is number {
  if (!isKobo(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive integer number of kobo`);
  }
}

/**
 * Parse a naira amount typed by a person ("1,500", "1500.5", "₦2,000.75") into kobo
 * using string arithmetic only. Returns null for anything invalid or with more than 2 decimals.
 */
export function parseNairaToKobo(input: string): number | null {
  const cleaned = input.trim().replace(/^₦/, '').replace(/,/g, '').trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const naira = match[1];
  const kobo = (match[2] ?? '').padEnd(2, '0');
  const total = Number(naira) * KOBO_PER_NAIRA + Number(kobo);
  return Number.isSafeInteger(total) ? total : null;
}

/** Format kobo for display, e.g. 150050 -> "₦1,500.50". */
export function formatKobo(kobo: number): string {
  const sign = kobo < 0 ? '-' : '';
  const abs = Math.abs(kobo);
  const naira = Math.floor(abs / KOBO_PER_NAIRA);
  const rest = String(abs % KOBO_PER_NAIRA).padStart(2, '0');
  return `${sign}₦${naira.toLocaleString('en-NG')}.${rest}`;
}
