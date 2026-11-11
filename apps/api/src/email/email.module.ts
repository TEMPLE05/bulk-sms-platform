import { Global, Module } from '@nestjs/common';
import { AppConfig } from '../config/config';
import { EMAIL_PROVIDER, EmailProvider } from './email.provider';
import { EmailService } from './email.service';
import { BrevoEmailProvider, ConsoleEmailProvider, ResendEmailProvider } from './providers';

@Global()
@Module({
  providers: [
    {
      provide: EMAIL_PROVIDER,
      inject: [AppConfig],
      useFactory: (config: AppConfig): EmailProvider => {
        const { EMAIL_PROVIDER: kind, EMAIL_API_KEY, EMAIL_FROM, EMAIL_FROM_NAME } = config.env;
        const from = { email: EMAIL_FROM, name: EMAIL_FROM_NAME };
        if (kind === 'console') return new ConsoleEmailProvider();
        if (!EMAIL_API_KEY) throw new Error(`EMAIL_API_KEY is required when EMAIL_PROVIDER=${kind}`);
        return kind === 'resend'
          ? new ResendEmailProvider(EMAIL_API_KEY, from)
          : new BrevoEmailProvider(EMAIL_API_KEY, from);
      },
    },
    EmailService,
  ],
  exports: [EmailService, EMAIL_PROVIDER],
})
export class EmailModule {}
