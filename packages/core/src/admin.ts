import { prisma } from "@growthos/db";
import { ForbiddenError, USD_TO_INR, round } from "@growthos/shared";

export async function requireSuperAdmin(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { isSuperAdmin: true } });
  if (!u?.isSuperAdmin) throw new ForbiddenError("Admin only");
}

export async function getAdminOverview(userId: string) {
  await requireSuperAdmin(userId);
  const since = new Date(Date.now() - 30 * 864e5);
  const [
    orgs,
    users,
    brands,
    subs,
    trends,
    ingestion,
    jobs,
    failedJobs,
    generations,
    byProvider,
    byModel,
    byBrand,
    revenue,
    flags,
    publications,
  ] = await Promise.all([
    prisma.organization.findMany({
      include: { subscription: true, _count: { select: { brands: true, members: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.user.count(),
    prisma.brand.count(),
    prisma.subscription.groupBy({ by: ["plan"], _count: true }),
    prisma.trend.count({ where: { isActive: true } }),
    prisma.trendIngestionRun.findMany({ orderBy: { startedAt: "desc" }, take: 10 }),
    prisma.job.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { brand: { select: { name: true } } },
    }),
    prisma.job.count({ where: { status: "FAILED" } }),
    prisma.generation.aggregate({
      where: { createdAt: { gte: since } },
      _sum: { costUsd: true, credits: true, inputTokens: true, outputTokens: true },
      _count: true,
    }),
    prisma.generation.groupBy({
      by: ["provider"],
      where: { createdAt: { gte: since } },
      _sum: { costUsd: true, credits: true },
      _count: true,
    }),
    prisma.generation.groupBy({
      by: ["model", "kind"],
      where: { createdAt: { gte: since } },
      _sum: { costUsd: true },
      _count: true,
      _avg: { latencyMs: true },
    }),
    prisma.generation.groupBy({
      by: ["brandId"],
      where: { createdAt: { gte: since }, brandId: { not: null } },
      _sum: { costUsd: true, credits: true },
      _count: true,
    }),
    prisma.paymentOrder.aggregate({
      where: { status: "PAID", paidAt: { gte: since } },
      _sum: { amountInr: true },
    }),
    prisma.featureFlag.findMany({ orderBy: { key: "asc" } }),
    prisma.publication.groupBy({ by: ["status"], _count: true }),
  ]);
  const brandNames = await prisma.brand.findMany({
    where: { id: { in: byBrand.map((b) => b.brandId!).filter(Boolean) } },
    select: { id: true, name: true, organization: { select: { name: true } } },
  });
  const costUsd = generations._sum.costUsd ?? 0;
  const balances = await Promise.all(
    orgs.map(async (o) => ({
      orgId: o.id,
      balance:
        (
          await prisma.creditLedgerEntry.findFirst({
            where: { organizationId: o.id },
            orderBy: { createdAt: "desc" },
          })
        )?.balanceAfter ?? 0,
    })),
  );
  return {
    totals: {
      organizations: orgs.length,
      users,
      brands,
      trends,
      failedJobs,
      generations: generations._count,
      aiCostUsd: round(costUsd, 4),
      aiCostInr: round(costUsd * USD_TO_INR, 0),
      creditsConsumed: generations._sum.credits ?? 0,
      revenueInr: revenue._sum.amountInr ?? 0,
      grossMarginInr: round((revenue._sum.amountInr ?? 0) - costUsd * USD_TO_INR, 0),
    },
    organizations: orgs.map((o) => ({
      ...o,
      balance: balances.find((b) => b.orgId === o.id)?.balance ?? 0,
    })),
    plans: subs,
    ingestion,
    jobs,
    costByProvider: byProvider,
    costByModel: byModel,
    costByBrand: byBrand.map((b) => ({ ...b, brand: brandNames.find((n) => n.id === b.brandId) })),
    featureFlags: flags,
    publications,
  };
}

export async function setFeatureFlag(userId: string, key: string, enabled: boolean) {
  await requireSuperAdmin(userId);
  return prisma.featureFlag.upsert({
    where: { key },
    update: { enabled },
    create: { key, enabled },
  });
}

export async function isFeatureEnabled(key: string, fallback = false): Promise<boolean> {
  const f = await prisma.featureFlag.findUnique({ where: { key } });
  return f?.enabled ?? fallback;
}
