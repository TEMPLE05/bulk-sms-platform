import { TransactionDto } from '@bulksms/shared';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { User } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { AppConfig } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';
import { toTransactionDto, WalletService } from '../wallet/wallet.service';
import { PaystackClient } from './paystack.client';

export interface PaystackWebhookEvent {
  event: string;
  data?: { reference?: string };
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackClient,
    private readonly wallet: WalletService,
    private readonly config: AppConfig,
  ) {}

  /** Creates a pending top-up and a Paystack checkout. The wallet is NOT credited here. */
  async initializeTopup(user: User, amountKobo: number) {
    // Paystack references allow only alphanumerics and - . =
    const reference = `topup-${randomBytes(12).toString('hex')}`;
    await this.prisma.transaction.create({
      data: {
        userId: user.id,
        type: 'topup',
        status: 'pending',
        amountKobo: BigInt(amountKobo),
        reference,
        description: 'Wallet top-up via Paystack',
      },
    });
    try {
      const { authorizationUrl } = await this.paystack.initialize({
        email: user.email,
        amountKobo,
        reference,
        callbackUrl: `${this.config.env.APP_URL}/wallet/callback`,
        metadata: { userId: user.id },
      });
      return { reference, authorizationUrl };
    } catch (err) {
      await this.prisma.transaction.update({
        where: { reference },
        data: { status: 'failed', description: 'Could not start Paystack checkout' },
      });
      throw err;
    }
  }

  async getTopup(user: User, reference: string): Promise<TransactionDto> {
    const tx = await this.prisma.transaction.findFirst({
      where: { reference, userId: user.id, type: 'topup' },
    });
    if (!tx) throw new NotFoundException('Top-up not found');
    return toTransactionDto(tx);
  }

  /**
   * Handle a webhook whose signature has ALREADY been verified by the controller.
   * Re-checks the payment with Paystack's verify endpoint before crediting; never trusts
   * the amount in the webhook body. Safe to call repeatedly for the same reference.
   */
  async handleWebhook(event: PaystackWebhookEvent): Promise<void> {
    if (event.event !== 'charge.success') return;
    const reference = event.data?.reference;
    if (!reference) return;

    const pending = await this.prisma.transaction.findUnique({ where: { reference } });
    if (!pending || pending.type !== 'topup') {
      this.logger.warn(`Paystack charge.success for unknown reference ${reference}; ignoring`);
      return;
    }
    if (pending.status === 'success') return;

    // Throws on network/provider errors -> non-2xx response -> Paystack retries later.
    const verified = await this.paystack.verify(reference);
    if (verified.status !== 'success' || verified.reference !== reference) {
      this.logger.warn(
        `Paystack verify for ${reference} returned status "${verified.status}"; not crediting`,
      );
      return;
    }

    const metadata = {
      paystack: {
        id: verified.id,
        channel: verified.channel ?? null,
        paidAt: verified.paid_at ?? null,
        amount: verified.amount,
        currency: verified.currency,
        fees: verified.fees ?? null,
      },
    };
    // A non-NGN charge is treated like a wrong amount: recorded, not credited.
    const verifiedAmount = verified.currency === 'NGN' ? verified.amount : -1;
    const result = await this.wallet.completeTopup(reference, verifiedAmount, metadata);
    if (result.status === 'amount_mismatch') {
      this.logger.error(
        `Top-up ${reference}: paid ${verified.amount} ${verified.currency}, expected ${pending.amountKobo} NGN kobo. Not credited.`,
      );
    } else if (result.status === 'credited') {
      this.logger.log(`Credited top-up ${reference} (${verified.amount} kobo) to user ${pending.userId}`);
    }
  }
}
