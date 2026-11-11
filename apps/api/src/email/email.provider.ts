export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** All outbound email goes through this interface; providers are adapters. */
export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');
