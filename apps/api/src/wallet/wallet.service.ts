import { assertPositiveKobo, Paginated, TransactionDto } from '@bulksms/shared';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, Transaction } from '@prisma/client';
import { toKoboNumber } from '../common/money';
import { Db, PrismaService } from '../prisma/prisma.service';

export class InsufficientBalanceError extends UnprocessableEntityException {
  constructor(
    readonly balanceKobo: number,
    readonly requiredKobo: number,
  ) {
    super({ statusCode: 422, message: 'Insufficient wallet balance', balanceKobo, requiredKobo });
  }
}

export interface LedgerEntryInput {
  userId: string;
  amountKobo: number;
  /** Unique idempotency key, e.g. `debit:<campaignId>` or `refund:<campaignId>`. */
  reference: string;
  description?: string;
  campaignId?: string;
  metadata?: Prisma.InputJsonValue;
}

export interface LedgerResult {
  transaction: Transaction;
  /** True when this reference had already been applied and nothing changed. */
  alreadyApplied: boolean;
}

export type TopupResult =
  | { status: 'credited'; transaction: Transaction }
  | { status: 'already_credited'; transaction: Transaction }
  | { status: 'amount_mismatch'; transaction: Transaction };

interface LockedWallet {
  id: string;
  balanceKobo: bigint;
}

interface LockedTransaction {
  id: string;
  userId: string;
  type: Transaction['type'];
  status: Transaction['status'];
  amountKobo: bigint;
}

/**
 * The only place wallet balances change. Every change:
 *  1. runs inside a DB transaction (the caller's, if one is passed in),
 *  2. locks the wallet row with SELECT ... FOR UPDATE, so concurrent changes for a user queue up,
 *  3. writes a transactions row with a unique reference, which makes retries idempotent.
 * The wallets table also has a CHECK (balanceKobo >= 0) constraint as a last line of defence.
 */
@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async getBalanceKobo(userId: string): Promise<number> {
    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) throw new NotFoundException('Wallet not found');
    return toKoboNumber(wallet.balanceKobo);
  }

  /** Take money out of a wallet (e.g. paying for a campaign). Throws InsufficientBalanceError. */
  debit(input: LedgerEntryInput, db?: Db): Promise<LedgerResult> {
    return this.applyEntry('debit', input, db);
  }

  /** Return money to a wallet (e.g. failed messages once a campaign settles). */
  refund(input: LedgerEntryInput, db?: Db): Promise<LedgerResult> {
    return this.applyEntry('refund', input, db);
  }

  /**
   * Credit a pending Paystack top-up. Call this ONLY after the webhook signature has been checked and
   * Paystack's verify endpoint has confirmed the payment. `verifiedAmountKobo` is the amount Paystack
   * says was paid; it must equal the amount we initialised, otherwise nothing is credited.
   */
  async completeTopup(
    reference: string,
    verifiedAmountKobo: number,
    metadata?: Prisma.InputJsonValue,
  ): Promise<TopupResult> {
    return this.prisma.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<LockedTransaction[]>`
        SELECT id, "userId", type, status, "amountKobo" FROM transactions
        WHERE reference = ${reference} FOR UPDATE`;
      if (!locked || locked.type !== 'topup')
        throw new NotFoundException(`No top-up with reference ${reference}`);

      if (locked.status === 'success') {
        const transaction = await tx.transaction.findUniqueOrThrow({ where: { id: locked.id } });
        return { status: 'already_credited', transaction };
      }

      if (BigInt(verifiedAmountKobo) !== locked.amountKobo) {
        const transaction = await tx.transaction.update({
          where: { id: locked.id },
          data: {
            status: 'failed',
            description: `Amount mismatch: expected ${locked.amountKobo} kobo, Paystack reported ${verifiedAmountKobo} kobo. Needs manual review.`,
            metadata,
          },
        });
        return { status: 'amount_mismatch', transaction };
      }

      const wallet = await this.lockWallet(tx, locked.userId);
      const balanceAfter = wallet.balanceKobo + locked.amountKobo;
      await tx.wallet.update({ where: { id: wallet.id }, data: { balanceKobo: balanceAfter } });
      const transaction = await tx.transaction.update({
        where: { id: locked.id },
        data: { status: 'success', balanceAfterKobo: balanceAfter, metadata },
      });
      return { status: 'credited', transaction };
    });
  }

  async listTransactions(userId: string, page: number, pageSize: number): Promise<Paginated<TransactionDto>> {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.transaction.count({ where: { userId } }),
    ]);
    return { items: rows.map(toTransactionDto), page, pageSize, total };
  }

  private async applyEntry(
    type: 'debit' | 'refund',
    input: LedgerEntryInput,
    db?: Db,
  ): Promise<LedgerResult> {
    assertPositiveKobo(input.amountKobo);
    const amount = BigInt(input.amountKobo);

    const run = async (tx: Db): Promise<LedgerResult> => {
      const wallet = await this.lockWallet(tx, input.userId);

      // Safe check-then-insert: the wallet lock serialises entries for this user.
      const existing = await tx.transaction.findUnique({ where: { reference: input.reference } });
      if (existing) {
        if (existing.userId !== input.userId || existing.type !== type || existing.amountKobo !== amount) {
          throw new ConflictException(`Reference ${input.reference} was already used for a different entry`);
        }
        return { transaction: existing, alreadyApplied: true };
      }

      const balanceAfter = type === 'debit' ? wallet.balanceKobo - amount : wallet.balanceKobo + amount;
      if (balanceAfter < 0n) {
        throw new InsufficientBalanceError(toKoboNumber(wallet.balanceKobo), input.amountKobo);
      }

      await tx.wallet.update({ where: { id: wallet.id }, data: { balanceKobo: balanceAfter } });
      const transaction = await tx.transaction.create({
        data: {
          userId: input.userId,
          type,
          status: 'success',
          amountKobo: amount,
          balanceAfterKobo: balanceAfter,
          reference: input.reference,
          description: input.description,
          campaignId: input.campaignId,
          metadata: input.metadata,
        },
      });
      return { transaction, alreadyApplied: false };
    };

    return db ? run(db) : this.prisma.$transaction(run);
  }

  private async lockWallet(tx: Db, userId: string): Promise<LockedWallet> {
    const [wallet] = await tx.$queryRaw<LockedWallet[]>`
      SELECT id, "balanceKobo" FROM wallets WHERE "userId" = ${userId} FOR UPDATE`;
    if (!wallet) throw new NotFoundException('Wallet not found');
    return wallet;
  }
}

export function toTransactionDto(t: Transaction): TransactionDto {
  return {
    id: t.id,
    type: t.type,
    status: t.status,
    amountKobo: toKoboNumber(t.amountKobo),
    balanceAfterKobo: t.balanceAfterKobo === null ? null : toKoboNumber(t.balanceAfterKobo),
    reference: t.reference,
    description: t.description,
    createdAt: t.createdAt.toISOString(),
  };
}
