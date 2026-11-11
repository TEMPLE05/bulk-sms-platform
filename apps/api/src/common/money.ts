/** Convert a Postgres bigint (kobo) to a JS number. Throws if it cannot be represented exactly. */
export function toKoboNumber(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`kobo value ${value} exceeds safe integer range`);
  }
  return Number(value);
}
