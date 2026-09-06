import { hmacSha256Hex, safeEqual } from "../security/crypto";

export interface CheckoutOrder {
  provider: string;
  orderId: string;
  amountInr: number;
  currency: "INR";
  /** For hosted checkout; mock returns an internal URL. */
  checkoutUrl?: string;
  keyId?: string;
}

export interface BillingProvider {
  readonly name: string;
  isAvailable(): boolean;
  createOrder(input: {
    amountInr: number;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<CheckoutOrder>;
  verifyWebhookSignature(rawBody: string, signature: string | null): boolean;
  verifyPaymentSignature(input: { orderId: string; paymentId: string; signature: string }): boolean;
}

export class MockBillingProvider implements BillingProvider {
  readonly name = "MOCK";
  isAvailable(): boolean {
    return true;
  }
  async createOrder(input: { amountInr: number; receipt: string }): Promise<CheckoutOrder> {
    const orderId = `order_mock_${input.receipt}`;
    return {
      provider: this.name,
      orderId,
      amountInr: input.amountInr,
      currency: "INR",
      checkoutUrl: `/app/billing/mock-checkout?order=${orderId}`,
    };
  }
  verifyWebhookSignature(): boolean {
    return true;
  }
  verifyPaymentSignature(): boolean {
    return true;
  }
}

export class RazorpayBillingProvider implements BillingProvider {
  readonly name = "RAZORPAY";
  constructor(
    private readonly keyId = process.env.RAZORPAY_KEY_ID,
    private readonly keySecret = process.env.RAZORPAY_KEY_SECRET,
    private readonly webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET,
  ) {}
  isAvailable(): boolean {
    return Boolean(this.keyId && this.keySecret);
  }
  async createOrder(input: {
    amountInr: number;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<CheckoutOrder> {
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: input.amountInr * 100,
        currency: "INR",
        receipt: input.receipt,
        notes: input.notes,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await res.json()) as { id?: string; error?: { description: string } };
    if (!res.ok || !data.id)
      throw new Error(`Razorpay order failed: ${data.error?.description ?? res.status}`);
    return {
      provider: this.name,
      orderId: data.id,
      amountInr: input.amountInr,
      currency: "INR",
      keyId: this.keyId,
    };
  }
  verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
    if (!this.webhookSecret || !signature) return false;
    return safeEqual(signature, hmacSha256Hex(this.webhookSecret, rawBody));
  }
  verifyPaymentSignature(input: {
    orderId: string;
    paymentId: string;
    signature: string;
  }): boolean {
    if (!this.keySecret) return false;
    return safeEqual(
      input.signature,
      hmacSha256Hex(this.keySecret, `${input.orderId}|${input.paymentId}`),
    );
  }
}

export function getBillingProvider(): BillingProvider {
  const rz = new RazorpayBillingProvider();
  return rz.isAvailable() ? rz : new MockBillingProvider();
}
