'use client';

import { formatKobo, MAX_TOPUP_KOBO, MIN_TOPUP_KOBO, parseNairaToKobo } from '@bulksms/shared/money';
import { useState } from 'react';
import { FormField } from '@/components/auth/form-field';
import { useApiForm } from '@/components/auth/use-api-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

const QUICK_AMOUNTS = [100_000, 500_000, 1_000_000, 5_000_000]; // kobo

export function FundWalletForm({ disabled }: { disabled?: boolean }) {
  const { pending, error, fieldErrors, run } = useApiForm();
  const [amount, setAmount] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const amountKobo = parseNairaToKobo(amount);
    if (amountKobo === null) return setLocalError('Enter an amount in naira, e.g. 5000');
    if (amountKobo < MIN_TOPUP_KOBO) return setLocalError(`Minimum top-up is ${formatKobo(MIN_TOPUP_KOBO)}`);
    if (amountKobo > MAX_TOPUP_KOBO) return setLocalError(`Maximum top-up is ${formatKobo(MAX_TOPUP_KOBO)}`);
    setLocalError(null);
    void run(async () => {
      const { authorizationUrl } = await api<{ authorizationUrl: string }>('/payments/paystack/initialize', {
        body: { amountKobo },
      });
      // Paystack checkout; it returns to /wallet/callback when done.
      window.location.assign(authorizationUrl);
    });
  }

  return (
    <form method="post" onSubmit={onSubmit} className="grid gap-4" noValidate>
      {error && <Alert variant="destructive">{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        {QUICK_AMOUNTS.map((k) => (
          <Button
            key={k}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAmount(String(k / 100))}
          >
            {formatKobo(k).replace('.00', '')}
          </Button>
        ))}
      </div>
      <FormField
        id="amount"
        label="Amount (₦)"
        inputMode="decimal"
        placeholder="5,000"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        errors={localError ? [localError] : fieldErrors.amountKobo}
        disabled={disabled}
      />
      <Button type="submit" disabled={disabled || pending}>
        {pending ? 'Opening Paystack…' : 'Pay with Paystack'}
      </Button>
      <p className="text-xs text-muted-foreground">
        Your wallet is credited automatically once Paystack confirms the payment.
      </p>
    </form>
  );
}
