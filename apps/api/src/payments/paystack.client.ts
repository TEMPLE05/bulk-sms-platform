import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../config/config';

export interface PaystackInitializeInput {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

export interface PaystackVerifiedTransaction {
  id: number;
  status: string; // 'success' | 'failed' | 'abandoned' | ...
  reference: string;
  amount: number; // kobo
  currency: string;
  channel?: string;
  paid_at?: string | null;
  fees?: number | null;
  customer?: { email?: string };
}

interface PaystackEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

/** Thin Paystack REST client. Swapped for a fake in tests. */
@Injectable()
export class PaystackClient {
  private readonly logger = new Logger(PaystackClient.name);

  constructor(private readonly config: AppConfig) {}

  async initialize(
    input: PaystackInitializeInput,
  ): Promise<{ authorizationUrl: string; accessCode: string }> {
    const data = await this.request<{ authorization_url: string; access_code: string }>(
      '/transaction/initialize',
      {
        method: 'POST',
        body: JSON.stringify({
          email: input.email,
          amount: input.amountKobo,
          currency: 'NGN',
          reference: input.reference,
          callback_url: input.callbackUrl,
          metadata: input.metadata,
        }),
      },
    );
    return { authorizationUrl: data.authorization_url, accessCode: data.access_code };
  }

  async verify(reference: string): Promise<PaystackVerifiedTransaction> {
    return this.request<PaystackVerifiedTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`, {
      method: 'GET',
    });
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const { PAYSTACK_BASE_URL, PAYSTACK_SECRET_KEY } = this.config.env;
    let res: Response;
    try {
      res = await fetch(`${PAYSTACK_BASE_URL}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      this.logger.error(`Paystack ${path} request failed: ${(err as Error).message}`);
      throw new BadGatewayException('Payment provider is unavailable, try again shortly');
    }
    const body = (await res.json().catch(() => null)) as PaystackEnvelope<T> | null;
    if (!res.ok || !body?.status) {
      this.logger.error(`Paystack ${path} returned ${res.status}: ${body?.message ?? 'no body'}`);
      throw new BadGatewayException(body?.message ?? 'Payment provider error');
    }
    return body.data;
  }
}
