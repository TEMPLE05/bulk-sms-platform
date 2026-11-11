import { LoginForm } from './login-form';

const NOTICES: Record<string, string> = {
  reset: 'Password updated. Sign in with your new password.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; notice?: string }>;
}) {
  const { next, notice } = await searchParams;
  // Only allow same-site relative redirects.
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  return <LoginForm next={safeNext} notice={notice ? NOTICES[notice] : undefined} />;
}
