import { SESSION_COOKIE } from '@bulksms/shared';
import { cookies } from 'next/headers';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

export type ServerResult<T> = { ok: true; data: T } | { ok: false; status: number };

/** Server-side API call that forwards the user's session cookie. */
export async function serverApi<T>(path: string): Promise<ServerResult<T>> {
  const session = (await cookies()).get(SESSION_COOKIE);
  const res = await fetch(`${API_URL}${path}`, {
    headers: session ? { Cookie: `${SESSION_COOKIE}=${session.value}` } : {},
    cache: 'no-store',
  });
  if (!res.ok) return { ok: false, status: res.status };
  return { ok: true, data: (await res.json()) as T };
}
