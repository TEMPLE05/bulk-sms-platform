'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormField } from '@/components/auth/form-field';
import { useApiForm } from '@/components/auth/use-api-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';

export default function SignupPage() {
  const router = useRouter();
  const { pending, error, fieldErrors, run } = useApiForm();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(async () => {
      await api('/auth/signup', {
        body: {
          name: form.get('name'),
          email: form.get('email'),
          phone: form.get('phone'),
          password: form.get('password'),
        },
      });
      router.push('/dashboard');
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Create your account</CardTitle>
        <CardDescription>Fund your wallet and start sending SMS.</CardDescription>
      </CardHeader>
      <form method="post" onSubmit={onSubmit} noValidate>
        <CardContent className="grid gap-4">
          {error && <Alert variant="destructive">{error}</Alert>}
          <FormField id="name" label="Full name" autoComplete="name" required errors={fieldErrors.name} />
          <FormField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            required
            errors={fieldErrors.email}
          />
          <FormField
            id="phone"
            label="Phone number"
            type="tel"
            autoComplete="tel"
            placeholder="0803 123 4567"
            required
            errors={fieldErrors.phone}
          />
          <FormField
            id="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters."
            required
            errors={fieldErrors.password}
          />
        </CardContent>
        <CardFooter className="mt-6 flex-col gap-3">
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? 'Creating account…' : 'Create account'}
          </Button>
          <p className="text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href="/login" className="text-foreground underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
