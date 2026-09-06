import { hmacSha256Hex, safeEqual } from "../security/crypto";

export interface OutboundMessage {
  to: string;
  body: string;
  templateName?: string;
  buttons?: { id: string; title: string }[];
}

export interface OutboundResult {
  externalId: string;
  status: "SENT" | "QUEUED";
}

export interface InboundMessage {
  externalId: string;
  from: string;
  to: string;
  text: string;
  buttonId?: string;
  receivedAt: Date;
}

export interface WhatsAppProvider {
  readonly name: string;
  isAvailable(): boolean;
  send(msg: OutboundMessage): Promise<OutboundResult>;
  parseInbound(payload: unknown): InboundMessage[];
  verifySignature(rawBody: string, signatureHeader: string | null): boolean;
}

export class MockWhatsAppProvider implements WhatsAppProvider {
  readonly name = "mock";
  readonly sent: OutboundMessage[] = [];
  isAvailable(): boolean {
    return true;
  }
  async send(msg: OutboundMessage): Promise<OutboundResult> {
    this.sent.push(msg);
    return {
      externalId: `wamid.mock.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`,
      status: "SENT",
    };
  }
  parseInbound(payload: unknown): InboundMessage[] {
    // Mock inbound shape: { from, to, text, buttonId? } or Cloud API shape.
    const p = payload as {
      from?: string;
      to?: string;
      text?: string;
      buttonId?: string;
      id?: string;
    };
    if (p && typeof p.from === "string") {
      return [
        {
          externalId: p.id ?? `wamid.mock.in.${Date.now()}`,
          from: p.from,
          to: p.to ?? "mock-business",
          text: p.text ?? "",
          buttonId: p.buttonId,
          receivedAt: new Date(),
        },
      ];
    }
    return parseCloudApiInbound(payload);
  }
  verifySignature(): boolean {
    return true;
  }
}

/** WhatsApp Business Cloud API (Graph). */
export class WhatsAppCloudProvider implements WhatsAppProvider {
  readonly name = "cloud";
  constructor(
    private readonly phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID,
    private readonly token = process.env.WHATSAPP_ACCESS_TOKEN,
    private readonly appSecret = process.env.WHATSAPP_APP_SECRET,
  ) {}
  isAvailable(): boolean {
    return Boolean(this.phoneNumberId && this.token);
  }
  async send(msg: OutboundMessage): Promise<OutboundResult> {
    const body = msg.buttons?.length
      ? {
          messaging_product: "whatsapp",
          to: msg.to,
          type: "interactive",
          interactive: {
            type: "button",
            body: { text: msg.body },
            action: {
              buttons: msg.buttons
                .slice(0, 3)
                .map((b) => ({ type: "reply", reply: { id: b.id, title: b.title.slice(0, 20) } })),
            },
          },
        }
      : { messaging_product: "whatsapp", to: msg.to, type: "text", text: { body: msg.body } };
    const res = await fetch(`https://graph.facebook.com/v21.0/${this.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json()) as { messages?: { id: string }[]; error?: { message: string } };
    if (!res.ok || !data.messages?.[0])
      throw new Error(`WhatsApp send failed: ${data.error?.message ?? res.status}`);
    return { externalId: data.messages[0].id, status: "SENT" };
  }
  parseInbound(payload: unknown): InboundMessage[] {
    return parseCloudApiInbound(payload);
  }
  verifySignature(rawBody: string, header: string | null): boolean {
    if (!this.appSecret) return false;
    if (!header) return false;
    return safeEqual(header.replace("sha256=", ""), hmacSha256Hex(this.appSecret, rawBody));
  }
}

interface CloudPayload {
  entry?: {
    changes?: {
      value?: {
        metadata?: { display_phone_number?: string };
        messages?: {
          id: string;
          from: string;
          timestamp: string;
          type: string;
          text?: { body: string };
          interactive?: { button_reply?: { id: string; title: string } };
          button?: { payload: string; text: string };
        }[];
      };
    }[];
  }[];
}

export function parseCloudApiInbound(payload: unknown): InboundMessage[] {
  const out: InboundMessage[] = [];
  const p = payload as CloudPayload;
  for (const entry of p?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const to = change.value?.metadata?.display_phone_number ?? "";
      for (const m of change.value?.messages ?? []) {
        const buttonId = m.interactive?.button_reply?.id ?? m.button?.payload;
        const text = m.text?.body ?? m.interactive?.button_reply?.title ?? m.button?.text ?? "";
        out.push({
          externalId: m.id,
          from: m.from,
          to,
          text,
          buttonId,
          receivedAt: new Date(Number(m.timestamp) * 1000 || Date.now()),
        });
      }
    }
  }
  return out;
}

let cachedWa: WhatsAppProvider | null = null;
export function getWhatsAppProvider(): WhatsAppProvider {
  if (cachedWa) return cachedWa;
  const cloud = new WhatsAppCloudProvider();
  cachedWa = cloud.isAvailable() ? cloud : new MockWhatsAppProvider();
  return cachedWa;
}
