'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormField } from '@/components/auth/form-field';
import { useApiForm } from '@/components/auth/use-api-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';

export function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const router = useRouter();
  const { pending, error, fieldErrors, run } = useApiForm();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(async () => {
      await api('/auth/login', { body: { email: form.get('email'), password: form.get('password') } });
      router.push(next);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Sign in</CardTitle>
        <CardDescription>Welcome back.</CardDescription>
      </CardHeader>
      <form method="post" onSubmit={onSubmit} noValidate>
        <CardContent className="grid gap-4">
          {notice && <Alert variant="success">{notice}</Alert>}
          {error && <Alert variant="destructive">{error}</Alert>}
          <FormField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            errors={fieldErrors.email}
          />
          <FormField
            id="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            errors={fieldErrors.password}
          />
          <Link href="/forgot-password" className="text-sm underline underline-offset-4">
            Forgot your password?
          </Link>
        </CardContent>
        <CardFooter className="mt-6 flex-col gap-3">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? 'Signing in…' : 'Sign in'}
          </Button>
          <p className="text-sm text-muted-foreground">
            New here?{' '}
            <Link href="/signup" className="text-foreground underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
