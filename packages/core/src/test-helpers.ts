import { prisma } from "@growthos/db";
import { resetDatabase } from "@growthos/db/test";
import { hashPassword } from "./auth";
import { createOrganization } from "./tenancy";
import { createBrand, updateBrandBrain } from "./brand-brain";
import { connectSocialAccount } from "./social-accounts";
import { ingestTrends, scoreTrendsForBrand } from "./trends/service";
import { generateMock } from "@growthos/ai";
import { resetRouter } from "./context";
import { resetStorageCache } from "@growthos/integrations";
import { createManagedTempDir } from "@growthos/shared/temp-dirs";

export interface Fixture {
  ownerId: string;
  /** Super-admin operator, used for pilot operations and admin-only services. */
  adminId: string;
  editorId: string;
  viewerId: string;
  outsiderId: string;
  orgId: string;
  otherOrgId: string;
  brandId: string;
  otherBrandId: string;
  igAccountId: string;
}

/** Fresh tenant fixture: org A (owner/editor/viewer) with a beauty brand; org B (outsider) with its own brand. */
export async function createFixture(opts: { withTrends?: boolean } = {}): Promise<Fixture> {
  // One managed scratch dir per worker, removed on exit or interrupt rather than left behind.
  process.env.STORAGE_LOCAL_DIR = createManagedTempDir("itest", process.pid);
  process.env.APP_URL = "http://localhost:3000";
  process.env.AI_PROVIDER = "mock";
  process.env.JOB_DRIVER = "inline";
  resetStorageCache();
  resetRouter();
  await resetDatabase();
  const pw = await hashPassword("password123");
  const [owner, editor, viewer, outsider] = await Promise.all(
    ["owner", "editor", "viewer", "outsider"].map((n) =>
      prisma.user.create({ data: { email: `${n}@test.in`, name: n, passwordHash: pw } }),
    ),
  );
  const admin = await prisma.user.create({
    data: {
      email: "operator@test.in",
      name: "GrowthOS Operator",
      passwordHash: pw,
      isSuperAdmin: true,
    },
  });
  // Fixture tenants are demo tenants. The real-customer data gate exempts demo organizations by
  // design — it exists to stop a REAL business's personal data entering the system before the
  // legal artefacts are approved, not to stop the test suite running. Tests that exercise the
  // gate itself create their own non-demo organization.
  const { org } = await createOrganization({
    userId: owner!.id,
    name: "Test Agency",
    type: "AGENCY",
    isDemo: true,
  });
  await prisma.organizationMember.createMany({
    data: [
      { organizationId: org.id, userId: editor!.id, role: "EDITOR" },
      { organizationId: org.id, userId: viewer!.id, role: "VIEWER" },
    ],
  });
  const { org: other } = await createOrganization({
    userId: outsider!.id,
    name: "Other Co",
    isDemo: true,
  });
  const brand = await createBrand({
    userId: owner!.id,
    organizationId: org.id,
    name: "Aura Test",
    industry: "beauty",
    city: "Mumbai",
    primaryLanguage: "en",
  });
  await updateBrandBrain(owner!.id, brand.id, {
    ...(generateMock("brand_extract", { name: "Aura Test", industry: "beauty" }) as object),
    brandName: "Aura Test",
    industry: "beauty",
    location: "Mumbai",
    languages: ["en", "hinglish"],
    colors: ["#be185d", "#111827"],
    whatsappLink: "https://wa.me/919999999999",
    contentObjectives: ["SALES", "LEADS"],
  });
  const otherBrand = await createBrand({
    userId: outsider!.id,
    organizationId: other.id,
    name: "Other Brand",
    industry: "restaurant",
    city: "Pune",
  });
  const ig = await connectSocialAccount(owner!.id, brand.id, {
    platform: "INSTAGRAM",
    handle: "auratest",
  });
  if (opts.withTrends) {
    await ingestTrends({ organizationId: org.id });
    await scoreTrendsForBrand(brand.id);
  }
  return {
    ownerId: owner!.id,
    adminId: admin.id,
    editorId: editor!.id,
    viewerId: viewer!.id,
    outsiderId: outsider!.id,
    orgId: org.id,
    otherOrgId: other.id,
    brandId: brand.id,
    otherBrandId: otherBrand.id,
    igAccountId: ig.id,
  };
}
