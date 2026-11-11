import { fundWalletSchema } from '@bulksms/shared';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  RawBodyRequest,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { User } from '@prisma/client';
import type { Request } from 'express';
import { z } from 'zod';
import { AuthGuard, CurrentUser, VerifiedEmailGuard } from '../auth/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AppConfig } from '../config/config';
import { verifyPaystackSignature } from './paystack-signature';
import { PaymentsService, PaystackWebhookEvent } from './payments.service';

@Controller('payments')
@UseGuards(AuthGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('paystack/initialize')
  @UseGuards(VerifiedEmailGuard)
  initialize(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(fundWalletSchema)) body: z.output<typeof fundWalletSchema>,
  ) {
    return this.payments.initializeTopup(user, body.amountKobo);
  }

  @Get('topups/:reference')
  getTopup(@CurrentUser() user: User, @Param('reference') reference: string) {
    return this.payments.getTopup(user, reference);
  }
}

@Controller('webhooks')
@SkipThrottle()
export class WebhooksController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly config: AppConfig,
  ) {}

  @Post('paystack')
  @HttpCode(200)
  async paystack(@Req() req: RawBodyRequest<Request>, @Headers('x-paystack-signature') signature?: string) {
    const raw = req.rawBody;
    if (!raw || !verifyPaystackSignature(raw, signature, this.config.env.PAYSTACK_SECRET_KEY)) {
      throw new UnauthorizedException('Invalid signature');
    }
    let event: PaystackWebhookEvent;
    try {
      event = JSON.parse(raw.toString('utf8')) as PaystackWebhookEvent;
    } catch {
      return { received: true };
    }
    await this.payments.handleWebhook(event);
    return { received: true };
  }
}
