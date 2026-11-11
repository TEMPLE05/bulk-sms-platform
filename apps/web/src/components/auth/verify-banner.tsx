'use client';

import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api, ApiRequestError } from '@/lib/api';

export function VerifyBanner({ email }: { email: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function resend() {
    setState('sending');
    try {
      await api('/auth/resend-verification', { method: 'POST' });
      setState('sent');
    } catch (err) {
      setState('error');
      setMessage(err instanceof ApiRequestError ? err.message : 'Could not resend');
    }
  }

  return (
    <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
      <span>
        Verify your email to fund your wallet. We sent a link to <strong>{email}</strong>.
        {state === 'sent' && ' A new link is on its way.'}
        {state === 'error' && ` ${message}`}
      </span>
      <Button size="sm" variant="outline" onClick={resend} disabled={state === 'sending' || state === 'sent'}>
        {state === 'sending' ? 'Sending…' : 'Resend email'}
      </Button>
    </Alert>
  );
}
