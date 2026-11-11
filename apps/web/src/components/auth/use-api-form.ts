'use client';

import { useState } from 'react';
import { ApiRequestError } from '@/lib/api';

/** Tracks submit state plus form-level and per-field errors from the API. */
export function useApiForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      await action();
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setFieldErrors(err.fieldErrors);
        if (Object.keys(err.fieldErrors).length === 0) setError(err.message);
      } else {
        setError('Something went wrong');
      }
    } finally {
      setPending(false);
    }
  }

  return { pending, error, fieldErrors, run };
}
