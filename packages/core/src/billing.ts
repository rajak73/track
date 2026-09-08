import { prisma, type PlanKey } from "@growthos/db";
import { getBillingProvider } from "@growthos/integrations";
import { CREDIT_PACKS, NotFoundError, PLANS, ValidationError } from "@growthos/shared";
import { getCreditBalance, getPremiumBudget, grantCredits } from "./credits";
import { authorizeOrg } from "./tenancy";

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
  const order = await prisma.paymentOrder.create({
    data: {
      organizationId,
      provider: getBillingProvider().name,
      kind: input.kind,
      itemKey: input.itemKey,
      amountInr,
    },
  });
  if (amountInr === 0) {
    await fulfilOrder(order.id, `free:${order.id}`);
    return { order, checkoutUrl: null, free: true as const };
  }
  const checkout = await getBillingProvider().createOrder({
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

/** Idempotent fulfilment (called by mock checkout or verified Razorpay webhook). */
export async function fulfilOrder(orderId: string, paymentRef: string) {
  const order = await prisma.paymentOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new NotFoundError("Order not found");
  if (order.status === "PAID") return order;
  if (order.kind === "PLAN") {
    const plan = PLANS[order.itemKey as PlanKey];
    const periodEnd = new Date();
    periodEnd.setMonth(periodEnd.getMonth() + 1);
    await prisma.subscription.upsert({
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
    await grantCredits({
      organizationId: order.organizationId,
      credits: plan.creditsPerMonth,
      reason: "PLAN_GRANT",
      description: `${plan.name} plan credits`,
      referenceKey: `order:${order.id}`,
    });
  } else {
    const pack = CREDIT_PACKS.find((p) => p.key === order.itemKey)!;
    await grantCredits({
      organizationId: order.organizationId,
      credits: pack.credits,
      reason: "PURCHASE",
      description: `${pack.credits} credit pack`,
      referenceKey: `order:${order.id}`,
    });
  }
  return prisma.paymentOrder.update({
    where: { id: orderId },
    data: { status: "PAID", paidAt: new Date() },
  });
}

/** Mock checkout completion (DEMO/without Razorpay). Requires billing permission on the org. */
export async function completeMockCheckout(userId: string, orderId: string) {
  const order = await prisma.paymentOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new NotFoundError("Order not found");
  await authorizeOrg(userId, order.organizationId, "org:billing");
  if (order.provider !== "MOCK") throw new ValidationError("Order is not a mock order");
  return fulfilOrder(orderId, `mock_pay_${Date.now()}`);
}

/** Razorpay webhook: verify signature, fulfil the referenced order. */
export async function handleRazorpayWebhook(rawBody: string, signature: string | null) {
  const provider = getBillingProvider();
  if (provider.name !== "RAZORPAY") throw new ValidationError("Razorpay not configured");
  if (!provider.verifyWebhookSignature(rawBody, signature))
    throw new ValidationError("Invalid signature");
  const payload = JSON.parse(rawBody) as {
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
