'use client';

import Link from 'next/link';
import { useState } from 'react';
import { FormField } from '@/components/auth/form-field';
import { useApiForm } from '@/components/auth/use-api-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';

export default function ForgotPasswordPage() {
  const { pending, error, fieldErrors, run } = useApiForm();
  const [sent, setSent] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(async () => {
      await api('/auth/forgot-password', { body: { email: form.get('email') } });
      setSent(true);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Reset your password</CardTitle>
        <CardDescription>We&apos;ll email you a link to choose a new password.</CardDescription>
      </CardHeader>
      {sent ? (
        <CardContent className="grid gap-4">
          <Alert variant="success">
            If an account exists for that email, a reset link is on its way. It expires in 1 hour.
          </Alert>
          <Link href="/login" className="text-sm underline underline-offset-4">
            Back to sign in
          </Link>
        </CardContent>
      ) : (
        <form method="post" onSubmit={onSubmit} noValidate>
          <CardContent className="grid gap-4">
            {error && <Alert variant="destructive">{error}</Alert>}
            <FormField
              id="email"
              label="Email"
              type="email"
              autoComplete="email"
              required
              errors={fieldErrors.email}
            />
          </CardContent>
          <CardFooter className="mt-6 flex-col gap-3">
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? 'Sending…' : 'Send reset link'}
            </Button>
            <Link href="/login" className="text-sm text-muted-foreground underline underline-offset-4">
              Back to sign in
            </Link>
          </CardFooter>
        </form>
      )}
    </Card>
  );
}
