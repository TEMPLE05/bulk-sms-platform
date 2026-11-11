'use client';

import { formatKobo } from '@bulksms/shared/money';
import type { TransactionDto } from '@bulksms/shared/types';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';

const POLL_MS = 2_000;
const MAX_POLLS = 30; // ~1 minute

/**
 * Paystack redirects here after checkout. We never credit from this page: the wallet is
 * credited by the verified webhook, so we just poll the top-up status until it settles.
 */
export function TopupStatus({ reference }: { reference: string }) {
  const [tx, setTx] = useState<TransactionDto | null>(null);
  const [error, setError] = useState<string | null>(reference ? null : 'Missing payment reference.');
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!reference) return;
    let polls = 0;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;

    async function poll() {
      try {
        const data = await api<TransactionDto>(`/payments/topups/${encodeURIComponent(reference)}`);
        if (cancelled) return;
        setTx(data);
        if (data.status !== 'pending') return;
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load payment');
        return;
      }
      if (++polls >= MAX_POLLS) return setTimedOut(true);
      timer = setTimeout(poll, POLL_MS);
    }
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reference]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Wallet top-up</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error && <Alert variant="destructive">{error}</Alert>}
        {!error && (!tx || tx.status === 'pending') && !timedOut && (
          <p className="text-sm text-muted-foreground">Waiting for Paystack to confirm your payment…</p>
        )}
        {timedOut && tx?.status === 'pending' && (
          <Alert variant="warning">
            We haven&apos;t received confirmation yet. If you completed the payment, your wallet will be
            credited as soon as Paystack confirms it. You can safely leave this page.
          </Alert>
        )}
        {tx?.status === 'success' && (
          <Alert variant="success">
            Payment confirmed. {formatKobo(tx.amountKobo)} has been added to your wallet.
          </Alert>
        )}
        {tx?.status === 'failed' && (
          <Alert variant="destructive">
            This payment was not credited. If you were charged, contact support with reference{' '}
            <span className="font-mono">{tx.reference}</span>.
          </Alert>
        )}
        <Button asChild>
          <Link href="/dashboard">Back to dashboard</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
