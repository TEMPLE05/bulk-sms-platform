import { paginationSchema, WalletDto } from '@bulksms/shared';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { User } from '@prisma/client';
import { z } from 'zod';
import { AuthGuard, CurrentUser } from '../auth/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { WalletService } from './wallet.service';

@Controller('wallet')
@UseGuards(AuthGuard)
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  async get(@CurrentUser() user: User): Promise<WalletDto> {
    return { balanceKobo: await this.wallet.getBalanceKobo(user.id) };
  }

  @Get('transactions')
  transactions(
    @CurrentUser() user: User,
    @Query(new ZodValidationPipe(paginationSchema)) query: z.output<typeof paginationSchema>,
  ) {
    return this.wallet.listTransactions(user.id, query.page, query.pageSize);
  }
}
