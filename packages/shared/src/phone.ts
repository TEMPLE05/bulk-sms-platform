export const NETWORKS = ['MTN', 'AIRTEL', 'GLO', 'NINE_MOBILE'] as const;
export type Network = (typeof NETWORKS)[number];

export const NETWORK_LABELS: Record<Network, string> = {
  MTN: 'MTN',
  AIRTEL: 'Airtel',
  GLO: 'Glo',
  NINE_MOBILE: '9mobile',
};

/**
 * Nigerian mobile prefixes in local format (leading 0).
 * Matching is longest-prefix-first, so 07025 (MTN, ex-Visafone) wins over a shorter entry.
 *
 * Note: with mobile number portability a ported number keeps its old prefix, so this is a
 * best guess used for pricing and routing. Keep this table in line with NCC allocations.
 */
const PREFIXES: Record<Network, string[]> = {
  MTN: [
    '0703',
    '0704',
    '0706',
    '07025',
    '07026',
    '0803',
    '0806',
    '0810',
    '0813',
    '0814',
    '0816',
    '0903',
    '0906',
    '0913',
    '0916',
  ],
  AIRTEL: ['0701', '0708', '0802', '0808', '0812', '0901', '0902', '0904', '0907', '0911', '0912'],
  GLO: ['0705', '0805', '0807', '0811', '0815', '0905', '0915'],
  NINE_MOBILE: ['0809', '0817', '0818', '0908', '0909'],
};

const PREFIX_TABLE: Array<[string, Network]> = (Object.entries(PREFIXES) as Array<[Network, string[]]>)
  .flatMap(([network, prefixes]) => prefixes.map((p): [string, Network] => ['234' + p.slice(1), network]))
  .sort((a, b) => b[0].length - a[0].length);

/**
 * Normalise a Nigerian mobile number to `234XXXXXXXXXX` (13 digits).
 * Accepts `0803...`, `803...`, `234803...`, `+234 803 ...`, `+234 (0) 803 ...` and common separators.
 * Returns null when the input is not a valid Nigerian mobile number.
 */
export function normalisePhone(input: string): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!/^\+?[\d\s\-().]+$/.test(trimmed)) return null;

  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('00234')) digits = digits.slice(2);

  let national: string;
  if (digits.length === 14 && digits.startsWith('2340')) national = digits.slice(4);
  else if (digits.length === 13 && digits.startsWith('234')) national = digits.slice(3);
  else if (digits.length === 11 && digits.startsWith('0')) national = digits.slice(1);
  else if (digits.length === 10) national = digits;
  else return null;

  // Nigerian mobile numbers: 70x, 80x, 81x, 90x, 91x.
  if (!/^[789][01]\d{8}$/.test(national)) return null;
  return '234' + national;
}

/** Detect the network from a number already normalised to `234XXXXXXXXXX`. */
export function detectNetwork(normalised: string): Network | null {
  if (!/^234\d{10}$/.test(normalised)) return null;
  for (const [prefix, network] of PREFIX_TABLE) {
    if (normalised.startsWith(prefix)) return network;
  }
  return null;
}

export interface ParsedPhone {
  phone: string;
  network: Network | null;
}

/** Normalise and detect network in one step. Returns null for invalid numbers. */
export function parsePhone(input: string): ParsedPhone | null {
  const phone = normalisePhone(input);
  if (!phone) return null;
  return { phone, network: detectNetwork(phone) };
}
