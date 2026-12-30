import { prisma, type PlanKey } from "@growthos/db";
import { getBillingProvider, mockBillingAllowed } from "@growthos/integrations";
import {
  AppError,
  CREDIT_PACKS,
  ForbiddenError,
  NotFoundError,
  PLANS,
  ValidationError,
  createLogger,
  defaultPlanFor,
  parseJsonBody,
} from "@growthos/shared";
import { getCreditBalance, getPremiumBudget, grantCreditsInTransaction } from "./credits";
import { authorizeOrg } from "./tenancy";

const logger = createLogger("billing");

export async function getBillingOverview(userId: string, organizationId: string) {
  await authorizeOrg(userId, organizationId, "org:read");
  const [sub, balance, orders, usage, premiumBudget] = await Promise.all([
    prisma.subscription.findUnique({ where: { organizationId } }),
    getCreditBalance(organizationId),
    prisma.paymentOrder.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.creditLedgerEntry.aggregate({
      where: {
        organizationId,
        reason: "CONSUMPTION",
        createdAt: { gte: new Date(Date.now() - 30 * 864e5) },
      },
      _sum: { delta: true },
    }),
    getPremiumBudget(organizationId),
  ]);
  return {
    subscription: sub,
    plan: PLANS[sub?.plan ?? "FREE"],
    balance,
    orders,
    consumedLast30Days: -(usage._sum.delta ?? 0),
    premiumBudget,
    plans: Object.values(PLANS),
    packs: CREDIT_PACKS,
    provider: getBillingProvider().name,
  };
}

export async function createCheckout(
  userId: string,
  organizationId: string,
  input: { kind: "PLAN" | "CREDIT_PACK"; itemKey: string },
) {
  await authorizeOrg(userId, organizationId, "org:billing");
  let amountInr: number;
  if (input.kind === "PLAN") {
    const plan = PLANS[input.itemKey as PlanKey];
    if (!plan) throw new ValidationError("Unknown plan");
    amountInr = plan.priceInrMonthly;
  } else {
    const pack = CREDIT_PACKS.find((p) => p.key === input.itemKey);
    if (!pack) throw new ValidationError("Unknown credit pack");
    amountInr = pack.priceInr;
  }
  const provider = getBillingProvider();
  // Refuse before writing anything, so an unpayable checkout leaves no orphan order behind.
  if (amountInr > 0 && !provider.isAvailable())
    throw new AppError("Payments are not available right now. Please contact support.", {
      status: 503,
      code: "BILLING_NOT_CONFIGURED",
    });
  const order = await prisma.paymentOrder.create({
    data: {
      organizationId,
      provider: provider.name,
      kind: input.kind,
      itemKey: input.itemKey,
      amountInr,
    },
  });
  if (amountInr === 0) {
    await fulfilOrder(order.id, `free:${order.id}`);
    return { order, checkoutUrl: null, free: true as const };
  }
  const checkout = await provider.createOrder({
    amountInr,
    receipt: order.id,
    notes: { organizationId, kind: input.kind, itemKey: input.itemKey },
  });
  await prisma.paymentOrder.update({
    where: { id: order.id },
    data: { externalId: checkout.orderId },
  });
  return {
    order,
    checkoutUrl: checkout.checkoutUrl ?? null,
    keyId: checkout.keyId ?? null,
    externalOrderId: checkout.orderId,
    free: false as const,
  };
}

/**
 * Idempotent, atomic fulfilment (called by mock checkout, a free plan, or a verified Razorpay
 * checkout callback or webhook).
 *
 * Razorpay retries webhooks and can deliver the same event twice at once. The order is claimed
 * with a conditional update (`status != PAID`) inside one transaction with the subscription change
 * and the credit grant: a concurrent duplicate waits on the row lock, then finds it already PAID
 * and does nothing. A failure anywhere rolls the whole fulfilment back, so an order is never
 * marked PAID without its credits, nor credited twice.
 */
export async function fulfilOrder(orderId: string, paymentRef: string) {
  const order = await prisma.paymentOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new NotFoundError("Order not found");
  if (order.status === "PAID") return order;

  const fulfilled = await prisma.$transaction(async (tx) => {
    const claim = await tx.paymentOrder.updateMany({
      where: { id: orderId, status: { not: "PAID" } },
      data: { status: "PAID", paidAt: new Date() },
    });
    if (claim.count === 0) return false; // a concurrent delivery got here first

    if (order.kind === "PLAN") {
      const plan = PLANS[order.itemKey as PlanKey];
      if (!plan) throw new AppError(`Order ${order.id} names an unknown plan`, { status: 500 });
      const periodEnd = new Date();
      periodEnd.setMonth(periodEnd.getMonth() + 1);
      await tx.subscription.upsert({
        where: { organizationId: order.organizationId },
        update: {
          plan: plan.key,
          status: "ACTIVE",
          provider: order.provider,
          externalId: paymentRef,
          // The period is NOT restarted here (§34). Moving currentPeriodStart forward made every
          // credit pack bought earlier in the month look as though it had never been paid for.
          currentPeriodEnd: periodEnd,
          creditsPerPeriod: plan.creditsPerMonth,
          premiumSecondsPerPeriod: plan.premiumSecondsPerMonth,
        },
        create: {
          organizationId: order.organizationId,
          plan: plan.key,
          status: "ACTIVE",
          provider: order.provider,
          externalId: paymentRef,
          currentPeriodEnd: periodEnd,
          creditsPerPeriod: plan.creditsPerMonth,
          premiumSecondsPerPeriod: plan.premiumSecondsPerMonth,
        },
      });
      // A free plan's credits are a monthly allowance, not something bought: switching between
      // the free plans must not hand them out again on every click.
      if (order.amountInr > 0)
        await grantCreditsInTransaction(tx, {
          organizationId: order.organizationId,
          credits: plan.creditsPerMonth,
          reason: "PLAN_GRANT",
          description: `${plan.name} plan credits`,
          referenceKey: `order:${order.id}`,
        });
    } else {
      const pack = CREDIT_PACKS.find((p) => p.key === order.itemKey);
      if (!pack)
        throw new AppError(`Order ${order.id} names an unknown credit pack`, { status: 500 });
      await grantCreditsInTransaction(tx, {
        organizationId: order.organizationId,
        credits: pack.credits,
        reason: "PURCHASE",
        description: `${pack.credits} credit pack`,
        referenceKey: `order:${order.id}`,
      });
    }
    return true;
  });
  if (!fulfilled) logger.info("order already fulfilled by a concurrent delivery", { orderId });
  return prisma.paymentOrder.findUniqueOrThrow({ where: { id: orderId } });
}

/** Mock checkout completion (DEMO/without Razorpay). Requires billing permission on the org. */
export async function completeMockCheckout(userId: string, orderId: string) {
  const order = await prisma.paymentOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new NotFoundError("Order not found");
  await authorizeOrg(userId, order.organizationId, "org:billing");
  // The mock checkout grants paid plans and credits for nothing. It exists for local development
  // and tests only; a staging or production deployment must never honour it, whatever provider
  // an order was created under.
  if (!mockBillingAllowed())
    throw new ForbiddenError("Mock checkout is disabled in this environment");
  if (order.provider !== "MOCK") throw new ValidationError("Order is not a mock order");
  return fulfilOrder(orderId, `mock_pay_${Date.now()}`);
}

/** Razorpay webhook: verify signature, fulfil the referenced order. */
export async function handleRazorpayWebhook(rawBody: string, signature: string | null) {
  const provider = getBillingProvider();
  if (provider.name !== "RAZORPAY") throw new ValidationError("Razorpay not configured");
  if (!provider.verifyWebhookSignature(rawBody, signature))
    throw new ValidationError("Invalid signature");
  const payload = parseJsonBody(rawBody) as {
    event: string;
    payload?: { payment?: { entity?: { id: string; order_id: string } } };
  };
  if (payload.event !== "payment.captured") return { handled: false };
  const p = payload.payload?.payment?.entity;
  if (!p) return { handled: false };
  const order = await prisma.paymentOrder.findFirst({ where: { externalId: p.order_id } });
  if (!order) return { handled: false };
  await fulfilOrder(order.id, p.id);
  return { handled: true };
}

/** Razorpay Checkout's success callback. Fulfils at once instead of waiting for the webhook. */
export async function confirmRazorpayPayment(
  userId: string,
  input: { orderId: string; paymentId: string; signature: string },
) {
  const provider = getBillingProvider();
  if (provider.name !== "RAZORPAY" || !provider.verifyPaymentSignature(input))
    throw new ValidationError("Payment could not be verified");
  const order = await prisma.paymentOrder.findFirst({
    where: { provider: "RAZORPAY", externalId: input.orderId },
  });
  if (!order) throw new NotFoundError("Order not found");
  await authorizeOrg(userId, order.organizationId, "org:billing");
  return fulfilOrder(order.id, input.paymentId);
}

export async function changePlanDirect(organizationId: string, plan: PlanKey) {
  const def = PLANS[plan];
  const periodEnd = new Date();
  periodEnd.setMonth(periodEnd.getMonth() + 1);
  await prisma.subscription.update({
    where: { organizationId },
    data: {
      plan,
      creditsPerPeriod: def.creditsPerMonth,
      premiumSecondsPerPeriod: def.premiumSecondsPerMonth,
      // Deliberately leaves currentPeriodStart alone (§34) — see fulfilOrder.
      currentPeriodEnd: periodEnd,
    },
  });
}

/**
 * Starts the next period, with its credits, for every subscription whose period has ended. Nothing
 * charges again yet, so a paid plan that ends drops to the free plan of its mode instead of running
 * on unpaid. Demo workspaces keep their seeded plan.
 */
export async function renewSubscriptions(now = new Date()) {
  const due = await prisma.subscription.findMany({
    where: { currentPeriodEnd: { lte: now }, organization: { isDemo: false } },
  });
  let renewed = 0;
  for (const sub of due) {
    const current = PLANS[sub.plan];
    const plan = current.priceInrMonthly > 0 ? PLANS[defaultPlanFor(current.mode)] : current;
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);
    renewed += await prisma.$transaction(async (tx) => {
      // Claimed on the period being closed, so overlapping runs renew it once.
      const claim = await tx.subscription.updateMany({
        where: { id: sub.id, currentPeriodEnd: sub.currentPeriodEnd },
        data: {
          plan: plan.key,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          creditsPerPeriod: plan.creditsPerMonth,
          premiumSecondsPerPeriod: plan.premiumSecondsPerMonth,
        },
      });
      if (!claim.count) return 0;
      await grantCreditsInTransaction(tx, {
        organizationId: sub.organizationId,
        credits: plan.creditsPerMonth,
        reason: "PLAN_GRANT",
        description: `${plan.name} plan credits`,
        referenceKey: `renewal:${sub.id}:${sub.currentPeriodEnd.toISOString()}`,
      });
      return 1;
    });
  }
  return renewed;
}
