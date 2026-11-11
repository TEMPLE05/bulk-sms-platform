import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-svh max-w-3xl flex-col justify-center gap-6 p-6">
      <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
        Bulk SMS for every Nigerian network
      </h1>
      <p className="text-lg text-muted-foreground">
        Fund your wallet with Paystack, upload your contacts and reach customers on MTN, Airtel, Glo and
        9mobile.
      </p>
      <div className="flex gap-3">
        <Button asChild size="lg">
          <Link href="/signup">Create an account</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    </main>
  );
}
