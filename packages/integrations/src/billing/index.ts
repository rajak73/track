import { AppError, isProductionLike } from "@growthos/shared";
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

/**
 * Staging/production without Razorpay keys. Paid checkout is refused outright: the mock provider
 * would otherwise hand out paid plans and credits to anyone who clicks "complete payment".
 */
export class UnconfiguredBillingProvider implements BillingProvider {
  readonly name = "UNCONFIGURED";
  isAvailable(): boolean {
    return false;
  }
  async createOrder(): Promise<CheckoutOrder> {
    throw new AppError("Payments are not available right now. Please contact support.", {
      status: 503,
      code: "BILLING_NOT_CONFIGURED",
    });
  }
  verifyWebhookSignature(): boolean {
    return false;
  }
  verifyPaymentSignature(): boolean {
    return false;
  }
}

/**
 * Razorpay when its keys are set. Otherwise the mock checkout, but only in development and test:
 * a production-like environment without keys gets a provider that refuses paid orders.
 */
export function getBillingProvider(env: NodeJS.ProcessEnv = process.env): BillingProvider {
  const rz = new RazorpayBillingProvider(
    env.RAZORPAY_KEY_ID,
    env.RAZORPAY_KEY_SECRET,
    env.RAZORPAY_WEBHOOK_SECRET,
  );
  if (rz.isAvailable()) return rz;
  return isProductionLike(env) ? new UnconfiguredBillingProvider() : new MockBillingProvider();
}

/** Whether the mock checkout may be completed in this environment. */
export function mockBillingAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return !isProductionLike(env);
}
