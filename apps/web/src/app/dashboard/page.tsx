import { formatKobo, type Paginated, type TransactionDto, type WalletDto } from '@bulksms/shared';
import Link from 'next/link';
import { VerifyBanner } from '@/components/auth/verify-banner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FundWalletForm } from '@/components/wallet/fund-wallet-form';
import { TransactionsTable } from '@/components/wallet/transactions-table';
import { serverApi } from '@/lib/server-api';
import { requireUser } from '@/lib/session';

export default async function DashboardPage() {
  const user = await requireUser();
  const [wallet, txs] = await Promise.all([
    serverApi<WalletDto>('/wallet'),
    serverApi<Paginated<TransactionDto>>('/wallet/transactions?pageSize=5'),
  ]);

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Hi, {user.name.split(' ')[0]}</h1>
      {!user.emailVerified && <VerifyBanner email={user.email} />}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>Wallet balance</CardDescription>
            <CardTitle className="text-4xl tabular-nums">
              {wallet.ok ? formatKobo(wallet.data.balanceKobo) : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Used to pay for SMS campaigns. Failed messages are refunded automatically.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Fund wallet</CardTitle>
            <CardDescription>Card, bank transfer or USSD via Paystack.</CardDescription>
          </CardHeader>
          <CardContent>
            <FundWalletForm disabled={!user.emailVerified} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Recent transactions</CardTitle>
          <Link href="/dashboard/transactions" className="text-sm underline underline-offset-4">
            View all
          </Link>
        </CardHeader>
        <CardContent>
          {txs.ok ? (
            <TransactionsTable items={txs.data.items} />
          ) : (
            <p className="text-sm text-destructive">Could not load transactions.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
