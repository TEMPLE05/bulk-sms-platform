'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api, ApiRequestError } from '@/lib/api';

export function VerifyEmail({ token }: { token: string }) {
  const [state, setState] = useState<'working' | 'done' | 'error'>(token ? 'working' : 'error');
  const [message, setMessage] = useState(token ? '' : 'This verification link is incomplete.');
  // Tokens are single-use; make sure we only submit once (React dev mode runs effects twice).
  const submitted = useRef(false);

  useEffect(() => {
    if (!token || submitted.current) return;
    submitted.current = true;
    api('/auth/verify-email', { body: { token } })
      .then(() => setState('done'))
      .catch((err) => {
        setState('error');
        setMessage(err instanceof ApiRequestError ? err.message : 'Verification failed');
      });
  }, [token]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Email verification</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {state === 'working' && <p className="text-sm text-muted-foreground">Verifying…</p>}
        {state === 'done' && (
          <Alert variant="success">Your email is verified. You can now fund your wallet.</Alert>
        )}
        {state === 'error' && (
          <Alert variant="destructive">
            {message} Sign in and use &quot;Resend email&quot; on your dashboard to get a new link.
          </Alert>
        )}
        {state !== 'working' && (
          <Button asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
