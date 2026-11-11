import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module';
import { PaymentsController, WebhooksController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PaystackClient } from './paystack.client';

@Module({
  imports: [WalletModule],
  controllers: [PaymentsController, WebhooksController],
  providers: [PaymentsService, PaystackClient],
})
export class PaymentsModule {}
