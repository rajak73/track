/**
 * Transactional email.
 *
 * Only one thing in GrowthOS sends email today — the password reset link — and it is the one
 * message an owner cannot do without: without it, forgetting a password means losing the account.
 * So this provider exists to make the claim "we emailed you" true or refuse to make it.
 *
 * Both supported providers are plain HTTPS APIs, so nothing is added to the dependency tree. SMTP
 * is deliberately NOT supported: pretending to support it and silently dropping the message is the
 * failure this module exists to prevent.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailResult {
  /** True only when the provider accepted the message. */
  sent: boolean;
  provider: string;
  /** Present when the provider rejected it, for the log — never shown to a customer. */
  error?: string;
}

export interface EmailProvider {
  readonly name: string;
  isAvailable(): boolean;
  send(msg: EmailMessage): Promise<EmailResult>;
}

const SEND_TIMEOUT_MS = 15_000;

/** Nothing is configured. Says so instead of claiming a send. */
export class NoopEmailProvider implements EmailProvider {
  readonly name = "none";
  isAvailable(): boolean {
    return false;
  }
  async send(): Promise<EmailResult> {
    return { sent: false, provider: this.name, error: "No email provider configured" };
  }
}

/** Records what it was asked to send, so tests can assert on it. */
export class MemoryEmailProvider implements EmailProvider {
  readonly name = "memory";
  readonly sent: EmailMessage[] = [];
  isAvailable(): boolean {
    return true;
  }
  async send(msg: EmailMessage): Promise<EmailResult> {
    this.sent.push(msg);
    return { sent: true, provider: this.name };
  }
}

export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend";
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}
  isAvailable(): boolean {
    return Boolean(this.apiKey && this.from);
  }
  async send(msg: EmailMessage): Promise<EmailResult> {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: this.from,
          to: [msg.to],
          subject: msg.subject,
          text: msg.text,
          ...(msg.html ? { html: msg.html } : {}),
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (!res.ok)
        return {
          sent: false,
          provider: this.name,
          error: `HTTP ${res.status}: ${await res.text()}`,
        };
      return { sent: true, provider: this.name };
    } catch (err) {
      return {
        sent: false,
        provider: this.name,
        error: err instanceof Error ? err.message : "failed",
      };
    }
  }
}

export class PostmarkEmailProvider implements EmailProvider {
  readonly name = "postmark";
  constructor(
    private readonly token: string,
    private readonly from: string,
  ) {}
  isAvailable(): boolean {
    return Boolean(this.token && this.from);
  }
  async send(msg: EmailMessage): Promise<EmailResult> {
    try {
      const res = await fetch("https://api.postmarkapp.com/email", {
        method: "POST",
        headers: {
          "X-Postmark-Server-Token": this.token,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          From: this.from,
          To: msg.to,
          Subject: msg.subject,
          TextBody: msg.text,
          ...(msg.html ? { HtmlBody: msg.html } : {}),
          MessageStream: "outbound",
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (!res.ok)
        return {
          sent: false,
          provider: this.name,
          error: `HTTP ${res.status}: ${await res.text()}`,
        };
      return { sent: true, provider: this.name };
    } catch (err) {
      return {
        sent: false,
        provider: this.name,
        error: err instanceof Error ? err.message : "failed",
      };
    }
  }
}

/**
 * The provider this deployment can actually send with.
 *
 * A sender address is required: every provider rejects a message without one, and discovering
 * that at the moment a customer is locked out is too late.
 */
export function getEmailProvider(env: NodeJS.ProcessEnv = process.env): EmailProvider {
  const from = env.EMAIL_FROM ?? "";
  if (env.RESEND_API_KEY && from) return new ResendEmailProvider(env.RESEND_API_KEY, from);
  if (env.POSTMARK_API_KEY && from) return new PostmarkEmailProvider(env.POSTMARK_API_KEY, from);
  return new NoopEmailProvider();
}

/** Whether a message sent right now would actually leave the building. */
export function emailSendingAvailable(env: NodeJS.ProcessEnv = process.env): boolean {
  return getEmailProvider(env).isAvailable();
}
