import { requireUser } from '@/lib/session';
import { TopupStatus } from './topup-status';

export default async function WalletCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string }>;
}) {
  const { reference, trxref } = await searchParams;
  const ref = reference ?? trxref ?? '';
  await requireUser(`/wallet/callback?reference=${encodeURIComponent(ref)}`);
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm">
        <TopupStatus reference={ref} />
      </div>
    </main>
  );
}
