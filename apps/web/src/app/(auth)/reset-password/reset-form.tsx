'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormField } from '@/components/auth/form-field';
import { useApiForm } from '@/components/auth/use-api-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const { pending, error, fieldErrors, run } = useApiForm();
  const [mismatch, setMismatch] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get('password') ?? '');
    if (password !== form.get('confirm')) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    void run(async () => {
      await api('/auth/reset-password', { body: { token, password } });
      router.push('/login?notice=reset');
    });
  }

  if (!token) {
    return (
      <Card>
        <CardContent className="grid gap-4">
          <Alert variant="destructive">This reset link is incomplete. Request a new one.</Alert>
          <Link href="/forgot-password" className="text-sm underline underline-offset-4">
            Request a new link
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Choose a new password</CardTitle>
        <CardDescription>You&apos;ll be signed out everywhere else.</CardDescription>
      </CardHeader>
      <form method="post" onSubmit={onSubmit} noValidate>
        <CardContent className="grid gap-4">
          {error && (
            <Alert variant="destructive">
              {error}{' '}
              <Link href="/forgot-password" className="underline underline-offset-4">
                Request a new link
              </Link>
            </Alert>
          )}
          <FormField
            id="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters."
            required
            errors={fieldErrors.password}
          />
          <FormField
            id="confirm"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            required
            errors={mismatch ? ['Passwords do not match'] : undefined}
          />
        </CardContent>
        <CardFooter className="mt-6">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? 'Saving…' : 'Update password'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
