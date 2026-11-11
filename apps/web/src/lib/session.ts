import type { PublicUser } from '@bulksms/shared';
import { redirect } from 'next/navigation';
import { serverApi } from './server-api';

/** Returns the signed-in user or redirects to /login. For server components. */
export async function requireUser(next = '/dashboard'): Promise<PublicUser> {
  const res = await serverApi<{ user: PublicUser }>('/auth/me');
  if (!res.ok) {
    if (res.status === 401) redirect(`/login?next=${encodeURIComponent(next)}`);
    throw new Error(`Could not load your account (HTTP ${res.status})`);
  }
  return res.data.user;
}
