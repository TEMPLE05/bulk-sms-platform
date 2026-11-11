import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../config/config';
import { EMAIL_PROVIDER, EmailProvider } from './email.provider';

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}

function layout(title: string, body: string, cta: { label: string; url: string }) {
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#111;max-width:560px;margin:auto;padding:24px">
<h2>${escapeHtml(title)}</h2><p>${escapeHtml(body)}</p>
<p><a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#111;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${escapeHtml(cta.label)}</a></p>
<p style="color:#666;font-size:13px">If the button does not work, copy this link:<br>${escapeHtml(cta.url)}</p>
</body></html>`;
  const text = `${title}\n\n${body}\n\n${cta.label}: ${cta.url}\n`;
  return { html, text };
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @Inject(EMAIL_PROVIDER) private readonly provider: EmailProvider,
    private readonly config: AppConfig,
  ) {}

  async sendVerification(to: string, name: string, token: string) {
    const url = `${this.config.env.APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
    const { html, text } = layout(
      'Verify your email',
      `Hi ${name}, confirm your email address to start funding your wallet. This link expires in 24 hours.`,
      { label: 'Verify email', url },
    );
    await this.deliver({ to, subject: 'Verify your email address', html, text });
  }

  async sendPasswordReset(to: string, name: string, token: string) {
    const url = `${this.config.env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
    const { html, text } = layout(
      'Reset your password',
      `Hi ${name}, we received a request to reset your password. This link expires in 1 hour. If you did not ask for this, ignore this email.`,
      { label: 'Reset password', url },
    );
    await this.deliver({ to, subject: 'Reset your password', html, text });
  }

  /** Email failures are logged, not thrown, so signup/reset requests don't fail on a provider outage. */
  private async deliver(message: Parameters<EmailProvider['send']>[0]) {
    try {
      await this.provider.send(message);
    } catch (err) {
      this.logger.error(`Failed to send "${message.subject}" to ${message.to}: ${(err as Error).message}`);
    }
  }
}
