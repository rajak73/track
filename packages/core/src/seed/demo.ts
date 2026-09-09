import { prisma, type Prisma } from "@growthos/db";
import { generateMock, MockImageProvider } from "@growthos/ai";
import { PLANS, randomCode, SALON_SERVICE_TEMPLATES, type RejectionReason } from "@growthos/shared";
import { hashPassword } from "../auth";
import { createOrganization, addMember } from "../tenancy";
import { createBrand, updateBrandBrain } from "../brand-brain";
import { seedCreatorDemo } from "./creator-demo";
import { connectSocialAccount } from "../social-accounts";
import { addCompetitor } from "../competitors";
import { ingestTrends, scoreTrendsForBrand } from "../trends/service";
import { generateOpportunities, decideOpportunity } from "../opportunities";
import { generatePreview, generateFinal } from "../content/generation";
import { localizeContent } from "../content/localization";
import { scheduleContent } from "../content/service";
import { processPublication, syncPublicationMetrics } from "../content/publishing";
import {
  createTrackingLinkInternal,
  recordClick,
  createLead,
  recordConversion,
  recordRevenue,
} from "../attribution";
import { syncBrandPerformance } from "../performance";
import { grantCredits } from "../credits";
import { getStorage } from "../context";
import { sendOpportunityDigest, handleInboundWhatsApp } from "../whatsapp-service";
import { changePlanDirect } from "../billing";
import {
  createPilotCohort,
  enrollBrandInPilot,
  markManualOnboardingStep,
  updatePilotCohort,
} from "../pilot-ops";
import { assertSeedAllowed } from "@growthos/shared";
import { updateSalonProfile } from "../salon-profile";

const log = (m: string) => console.log(`[seed] ${m}`);

const DEMO_BRANDS = [
  {
    name: "Aura Botanicals",
    industry: "beauty",
    city: "Mumbai",
    website: "https://aurabotanicals.example.in",
    instagram: "aura.botanicals",
    languages: ["en", "hinglish", "hi"],
    colors: ["#be185d", "#1f1235"],
    whatsapp: "919876543210",
    objectives: ["SALES", "ENGAGEMENT"],
  },
  {
    name: "Glow & Grace Salon",
    industry: "salon",
    city: "Hyderabad",
    website: "https://glowandgrace.example.in",
    instagram: "glowgrace.hyd",
    languages: ["hinglish", "en", "hi"],
    colors: ["#7c3aed", "#0f172a"],
    whatsapp: "919876501234",
    objectives: ["LEADS", "FOOTFALL"],
  },
  {
    name: "Spice Route Kitchen",
    industry: "restaurant",
    city: "Bengaluru",
    website: "https://spiceroute.example.in",
    instagram: "spiceroute.blr",
    languages: ["en", "hinglish"],
    colors: ["#ea580c", "#292524"],
    whatsapp: "919876511111",
    objectives: ["FOOTFALL", "SALES"],
  },
  {
    name: "BoltCharge",
    industry: "d2c",
    city: "Bengaluru",
    website: "https://boltcharge.example.in",
    instagram: "boltcharge.in",
    languages: ["en", "hinglish"],
    colors: ["#0ea5e9", "#020617"],
    whatsapp: "919876522222",
    objectives: ["SALES", "AWARENESS"],
  },
] as const;

const COMPETITORS: Record<string, { name: string; handle: string }[]> = {
  beauty: [
    { name: "Petal & Pure", handle: "@petalandpure" },
    { name: "DermaDesi", handle: "@dermadesi" },
  ],
  salon: [
    { name: "Luxe Locks Studio", handle: "@luxelocks.hyd" },
    { name: "Mane Street", handle: "@manestreet.jubilee" },
  ],
  restaurant: [
    { name: "Biryani Bhai", handle: "@biryanibhai.blr" },
    { name: "Cafe Kanteen", handle: "@cafekanteen" },
  ],
  d2c: [
    { name: "VoltKart", handle: "@voltkart" },
    { name: "ChargeUp India", handle: "@chargeup.in" },
  ],
};

const LEAD_NAMES = [
  "Priya Sharma",
  "Rahul Verma",
  "Ananya Iyer",
  "Karan Mehta",
  "Sneha Reddy",
  "Arjun Nair",
  "Divya Kulkarni",
  "Vikram Singh",
  "Neha Gupta",
  "Rohan Das",
  "Meera Pillai",
  "Aditya Joshi",
  "Pooja Patel",
  "Sameer Khan",
  "Ishita Bose",
  "Nikhil Rao",
  "Tanvi Desai",
  "Manish Yadav",
  "Kavya Menon",
  "Siddharth Jain",
];

function daysAgo(n: number, hour = 19): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/** Marks the cohort this seed owns, so a re-seed can retire the previous one. */
const DEMO_COHORT_NOTE = "Demo cohort seeded for the operator cockpit.";

export async function seedDemo(opts: { email?: string; password?: string } = {}) {
  assertSeedAllowed();
  const email = opts.email ?? process.env.DEMO_EMAIL ?? "demo@growthos.in";
  const password = opts.password ?? process.env.DEMO_PASSWORD ?? "demo1234";
  log("removing previous demo data");
  await prisma.organization.deleteMany({ where: { isDemo: true } });
  await prisma.user.deleteMany({
    where: {
      email: {
        in: [
          email,
          "operator@growthos.in",
          "editor@growthos.in",
          "reviewer@growthos.in",
          "owner@salonowner.in",
        ],
      },
    },
  });
  await prisma.trend.deleteMany({
    where: { sourceProvider: { in: ["MANUAL", "COMPETITOR", "USER_URL"] } },
  });
  // Cohorts are not org-scoped, so deleting the demo organizations leaves them behind. Without
  // this every re-seed added another identically named cohort, and the operator cockpit filled
  // up with duplicates of which only the newest had any salons in it.
  await prisma.pilotCohort.deleteMany({ where: { notes: DEMO_COHORT_NOTE } });

  // The demo account is a CUSTOMER account. It used to carry isSuperAdmin, which made anyone
  // with the demo URL an operator: they could read every pilot salon's revenue, our cost of
  // goods and what each customer pays per month, and the operator-only items appeared in the
  // customer sidebar. Operator work belongs to the separate account created below (§53).
  const owner = await prisma.user.create({
    data: {
      email,
      name: "Demo Owner",
      passwordHash: await hashPassword(password),
      emailVerified: new Date(),
    },
  });
  // A distinct operator identity, so the admin console has a way in that is not a customer login.
  const operator = await prisma.user.create({
    data: {
      email: "operator@growthos.in",
      name: "GrowthOS Operator",
      passwordHash: await hashPassword(password),
      isSuperAdmin: true,
      emailVerified: new Date(),
    },
  });
  const editor = await prisma.user.create({
    data: {
      email: "editor@growthos.in",
      name: "Kabir Editor",
      passwordHash: await hashPassword(password),
      emailVerified: new Date(),
    },
  });
  const reviewer = await prisma.user.create({
    data: {
      email: "reviewer@growthos.in",
      name: "Riya Reviewer",
      passwordHash: await hashPassword(password),
      emailVerified: new Date(),
    },
  });
  const { org } = await createOrganization({
    userId: owner.id,
    name: "Bharat Growth Collective",
    type: "AGENCY",
    isDemo: true,
  });
  await addMember({ organizationId: org.id, userId: editor.id, role: "EDITOR" });
  await addMember({ organizationId: org.id, userId: reviewer.id, role: "REVIEWER" });
  await changePlanDirect(org.id, "AGENCY");
  await grantCredits({
    organizationId: org.id,
    credits: PLANS.AGENCY.creditsPerMonth,
    reason: "PLAN_GRANT",
    description: "Agency plan credits",
    referenceKey: `grant:${org.id}:agency`,
  });
  await prisma.paymentOrder.create({
    data: {
      organizationId: org.id,
      provider: "MOCK",
      kind: "PLAN",
      itemKey: "AGENCY",
      amountInr: PLANS.AGENCY.priceInrMonthly,
      status: "PAID",
      paidAt: daysAgo(12),
      externalId: `order_mock_seed_${randomCode(6)}`,
    },
  });
  log(`org ${org.name} created`);

  // Second, isolated tenant to demonstrate tenant isolation.
  const owner2 = await prisma.user.create({
    data: {
      email: "owner@salonowner.in",
      name: "Sunita (Salon Owner)",
      passwordHash: await hashPassword(password),
      emailVerified: new Date(),
    },
  });
  const { org: org2 } = await createOrganization({
    userId: owner2.id,
    name: "Sunita's Salon",
    type: "BRAND",
    isDemo: true,
  });
  await createBrand({
    userId: owner2.id,
    organizationId: org2.id,
    name: "Sunita Beauty Lounge",
    industry: "salon",
    city: "Jaipur",
    primaryLanguage: "hinglish",
    isDemo: true,
  });

  log("ingesting seeded trends");
  await ingestTrends({ organizationId: org.id });

  const brands = [];
  const imageProvider = new MockImageProvider();
  for (const b of DEMO_BRANDS) {
    const brand = await createBrand({
      userId: owner.id,
      organizationId: org.id,
      name: b.name,
      industry: b.industry,
      city: b.city,
      website: b.website,
      instagramHandle: b.instagram,
      primaryLanguage: b.languages[0],
      isDemo: true,
    });
    const extracted = generateMock("brand_extract", {
      name: b.name,
      industry: b.industry,
    }) as Record<string, unknown>;
    await updateBrandBrain(owner.id, brand.id, {
      ...(extracted as object),
      brandName: b.name,
      industry: b.industry,
      location: b.city,
      languages: [...b.languages],
      colors: [...b.colors],
      whatsappLink: `https://wa.me/${b.whatsapp}`,
      contentObjectives: [...b.objectives],
      website: b.website,
      socialLinks: {
        instagram: `https://instagram.com/${b.instagram}`,
        whatsapp: `https://wa.me/${b.whatsapp}`,
      },
      serviceRegions: [b.city, "Pan-India delivery"],
    });
    // Salon brands get the full vertical profile so the pilot flow is demonstrable end to end.
    if (b.industry === "salon") {
      await updateSalonProfile(owner.id, brand.id, {
        services: SALON_SERVICE_TEMPLATES,
        bookingWhatsapp: b.whatsapp,
        offers: [
          {
            title: "20% off keratin this month",
            details: "Valid on weekdays",
            validTill: "31 Oct",
          },
        ],
        assetInventory: {
          beforeAfter: 6,
          interior: 3,
          team: 2,
          testimonials: 4,
          serviceFootage: 2,
        },
        claims: [
          {
            text: "Best keratin in Jubilee Hills, my hair still feels soft after 3 months",
            author: "Anjali R.",
            verified: false,
            evidenceUrl: "",
          },
          {
            text: "Booked through their Reel and got an appointment the same day",
            author: "Sneha K.",
            verified: false,
            evidenceUrl: "",
          },
        ],
      });
    }
    await prisma.brand.update({ where: { id: brand.id }, data: { onboardingStep: 4 } });
    // Brand assets: logo + 4 product images
    const storage = getStorage();
    const logo = await imageProvider.generate({
      prompt: b.name,
      width: 300,
      height: 300,
      brandColors: [...b.colors],
      label: b.name.split(" ")[0],
    });
    const logoObj = await storage.put(
      `brands/${brand.id}/assets/logo.png`,
      logo.bytes,
      "image/png",
    );
    const logoAsset = await prisma.mediaAsset.create({
      data: {
        brandId: brand.id,
        kind: "LOGO",
        storageKey: logoObj.key,
        mimeType: "image/png",
        sizeBytes: logoObj.sizeBytes,
        width: 300,
        height: 300,
        source: "SEED",
        label: "Logo",
      },
    });
    await prisma.brand.update({ where: { id: brand.id }, data: { logoAssetId: logoAsset.id } });
    const products = (extracted.products as { name: string }[]).slice(0, 4);
    for (let i = 0; i < products.length; i++) {
      const img = await imageProvider.generate({
        prompt: products[i]!.name,
        width: 1080,
        height: 1350,
        brandColors: [b.colors[1], b.colors[0]],
        label: products[i]!.name,
        seed: i,
      });
      const obj = await storage.put(
        `brands/${brand.id}/assets/product-${i + 1}.png`,
        img.bytes,
        "image/png",
      );
      await prisma.mediaAsset.create({
        data: {
          brandId: brand.id,
          kind: "IMAGE",
          storageKey: obj.key,
          mimeType: "image/png",
          sizeBytes: obj.sizeBytes,
          width: 1080,
          height: 1350,
          source: "SEED",
          label: products[i]!.name,
          tags: ["product"],
        },
      });
    }
    await connectSocialAccount(owner.id, brand.id, {
      platform: "INSTAGRAM",
      handle: b.instagram,
      followers: 4000 + Math.floor(Math.random() * 40000),
    });
    await connectSocialAccount(owner.id, brand.id, {
      platform: "YOUTUBE",
      handle: `${b.instagram}.shorts`,
      followers: 1000 + Math.floor(Math.random() * 9000),
    });
    for (const c of COMPETITORS[b.industry] ?? [])
      await addCompetitor(owner.id, brand.id, {
        name: c.name,
        platform: "INSTAGRAM",
        handle: c.handle,
      });
    await prisma.identityConsent.create({
      data: {
        brandId: brand.id,
        identityId: `founder-${brand.slug}`,
        displayName: `${b.name} founder`,
        faceConsent: b.industry === "salon",
        voiceConsent: true,
        commercialUseConsent: b.industry === "salon",
        grantedAt: daysAgo(20),
        evidenceUrl: null,
      },
    });
    brands.push({ brand, cfg: b });
    log(`brand ${b.name} ready`);
  }

  const REJECTIONS: RejectionReason[] = [
    "TOO_GENERIC",
    "WRONG_TONE",
    "NOT_MY_BRAND",
    "ALREADY_USED",
    "BAD_TREND",
  ];
  let leadCursor = 0;
  for (const [bi, { brand, cfg }] of brands.entries()) {
    await scoreTrendsForBrand(brand.id);
    const opps = await generateOpportunities(brand.id, { limit: 8 });
    log(`${cfg.name}: ${opps.length} opportunities`);
    // Decisions: first 4 approved, next 2 rejected, 1 saved, rest proposed (Blitz demo)
    const approved = [];
    for (const [i, o] of opps.entries()) {
      if (i < 4)
        approved.push(await decideOpportunity(owner.id, brand.id, o.id, { decision: "APPROVE" }));
      else if (i < 6)
        await decideOpportunity(reviewer.id, brand.id, o.id, {
          decision: "REJECT",
          rejectionReason: REJECTIONS[(bi + i) % REJECTIONS.length],
          note: "Doesn't fit this month's campaign",
        });
      else if (i === 6) await decideOpportunity(owner.id, brand.id, o.id, { decision: "SAVE" });
    }
    // Backdate decisions for analytics realism
    await prisma.contentOpportunity.updateMany({
      where: { brandId: brand.id, status: { not: "PROPOSED" } },
      data: { decidedAt: daysAgo(10 + bi) },
    });

    // Extra historical published items (older) to give the learning loop enough sample size
    const items = [];
    for (const [i, o] of approved.entries()) {
      const { item } = await generatePreview(o.id, { userId: editor.id });
      if (i === 0 && cfg.languages.includes("hinglish"))
        await localizeContent(editor.id, brand.id, item.id, {
          language: "hinglish",
          region: cfg.city,
        });
      if (i < 3) await generateFinal(item.id, { userId: editor.id });
      items.push({ item, index: i });
    }
    const accounts = await prisma.socialAccount.findMany({ where: { brandId: brand.id } });
    const ig = accounts.find((a) => a.platform === "INSTAGRAM")!;
    const yt = accounts.find((a) => a.platform === "YOUTUBE")!;
    // item 0,1 → published in the past; item 2 → scheduled in future; item 3 → needs approval (preview only)
    for (const { item, index } of items) {
      if (index >= 2) {
        if (index === 2)
          await scheduleContent(owner.id, brand.id, item.id, {
            scheduledAt: new Date(Date.now() + (2 + bi) * 36e5),
            timezone: "Asia/Kolkata",
            socialAccountIds: [ig.id],
          });
        continue;
      }
      const publishedAt = daysAgo(3 + index * 6 + bi * 2, index === 0 ? 19 : 11);
      const wa = await createTrackingLinkInternal(brand.id, {
        kind: "WHATSAPP",
        destinationUrl: cfg.whatsapp,
        contentItemId: item.id,
        label: "WhatsApp CTA",
      });
      const web = await createTrackingLinkInternal(brand.id, {
        kind: "WEBSITE",
        destinationUrl: cfg.website,
        contentItemId: item.id,
        label: "Website",
      });
      const sched = await scheduleContent(owner.id, brand.id, item.id, {
        scheduledAt: publishedAt,
        timezone: "Asia/Kolkata",
        socialAccountIds: index === 0 ? [ig.id, yt.id] : [ig.id],
      });
      for (const p of sched.publications) {
        const pub = await processPublication(p.id);
        await prisma.publication.update({
          where: { id: pub.id },
          data: { publishedAt, createdAt: publishedAt, scheduledFor: publishedAt },
        });
      }
      await prisma.contentItem.update({
        where: { id: item.id },
        data: { publishedAt, createdAt: daysAgo(4 + index * 6 + bi * 2), status: "PUBLISHED" },
      });
      // Clicks + leads attributed to this content
      const clickCount = 6 + ((bi + index) % 5) * 3;
      const visitors: string[] = [];
      for (let c = 0; c < clickCount; c++) {
        const v = `visitor_${brand.slug}_${index}_${c}`;
        visitors.push(v);
        await recordClick(c % 3 === 0 ? web.code : wa.code, {
          visitorId: v,
          userAgent: "Mozilla/5.0 (Linux; Android 13)",
          referrer: "https://instagram.com",
        });
      }
      await prisma.clickEvent.updateMany({
        where: { trackingLink: { contentItemId: item.id } },
        data: { occurredAt: new Date(publishedAt.getTime() + 3 * 36e5) },
      });
      const leadCount = index === 0 ? 4 + (bi % 3) : 2;
      for (let l = 0; l < leadCount; l++) {
        const name = LEAD_NAMES[leadCursor++ % LEAD_NAMES.length]!;
        const { lead } = await createLead(brand.id, {
          name,
          phone: `98${String(10000000 + leadCursor * 7919).slice(0, 8)}`,
          email: `${name.toLowerCase().replace(/\s+/g, ".")}${leadCursor}@example.com`,
          source: l % 2 === 0 ? "WHATSAPP" : "LEAD_FORM",
          visitorId: visitors[l],
          trackingCode: l % 2 === 0 ? wa.code : web.code,
        });
        await prisma.lead.update({
          where: { id: lead.id },
          data: {
            createdAt: new Date(publishedAt.getTime() + (5 + l * 9) * 36e5),
            status: l === 0 ? "CONVERTED" : l === 1 ? "QUALIFIED" : l === 2 ? "CONTACTED" : "NEW",
          },
        });
        if (l === 0) {
          const conv = await recordConversion(brand.id, {
            leadId: lead.id,
            type: cfg.industry === "salon" ? "BOOKING" : "PURCHASE",
            value: 899 + bi * 900,
            occurredAt: new Date(publishedAt.getTime() + 30 * 36e5),
          });
          await recordRevenue(brand.id, {
            amount: 899 + bi * 900 + index * 250,
            leadId: lead.id,
            conversionId: conv.id,
            source: bi % 2 === 0 ? "RAZORPAY" : "MANUAL",
            // Seeded money is invented. Without these two overrides recordRevenue infers
            // REAL/VERIFIED from the payment source, and the one mechanism built to stop an
            // owner mistaking demo rupees for real ones would certify the demo rupees instead.
            sourceClass: "SYNTHETIC",
            verificationStatus: "UNVERIFIED",
            externalId: `pay_${randomCode(10)}`,
            description: `${cfg.industry === "salon" ? "Keratin booking" : "Order"} via ${l % 2 === 0 ? "WhatsApp" : "website"}`,
            occurredAt: new Date(publishedAt.getTime() + 31 * 36e5),
          });
          if (index === 0)
            await recordRevenue(brand.id, {
              amount: 499 + bi * 300,
              leadId: lead.id,
              source: "WEBHOOK",
              sourceClass: "SYNTHETIC",
              verificationStatus: "UNVERIFIED",
              externalId: `order_${randomCode(10)}`,
              description: "Repeat order (webhook)",
              occurredAt: new Date(publishedAt.getTime() + 120 * 36e5),
            });
        }
      }
      const pubs = await prisma.publication.findMany({ where: { contentItemId: item.id } });
      for (const p of pubs) await syncPublicationMetrics(p.id);
    }
    await syncBrandPerformance(brand.id);
    log(`${cfg.name}: content, publications, leads and revenue seeded`);
  }

  // WhatsApp digest demo for the salon (mock provider) + an inbound approval
  const salon = brands.find((b) => b.cfg.industry === "salon")!;
  await generateOpportunities(salon.brand.id, { limit: 3 });
  const digest = await sendOpportunityDigest(salon.brand.id, salon.cfg.whatsapp);
  if (digest)
    await handleInboundWhatsApp({
      from: salon.cfg.whatsapp,
      to: "mock-business",
      text: "approve 1",
      id: `wamid.seed.${randomCode(6)}`,
    });

  // Pilot cohort so the operator cockpit and KPIs have real (demo) data to render.
  const salonBrand = brands.find((b) => b.cfg.industry === "salon");
  if (salonBrand) {
    const cohort = await createPilotCohort(operator.id, {
      name: "Hyderabad founding pilot",
      city: "Hyderabad",
      startDate: daysAgo(35),
      foundingPriceInr: 1499,
      notes: DEMO_COHORT_NOTE,
    });
    await updatePilotCohort(operator.id, cohort.id, { status: "ACTIVE" });
    await enrollBrandInPilot(operator.id, {
      cohortId: cohort.id,
      brandId: salonBrand.brand.id,
      priceInr: 1499,
    });
    await prisma.pilotMembership.update({
      where: { brandId: salonBrand.brand.id },
      data: { joinedAt: daysAgo(35), nextFollowUpAt: daysAgo(-2) },
    });
    for (const step of [
      "services",
      "assets",
      "trackingTested",
      "bookingExplained",
      "paymentExplained",
    ]) {
      await markManualOnboardingStep(operator.id, salonBrand.brand.id, step);
    }
    // Record realistic operator effort and owner verdicts on the salon's content.
    const salonContent = await prisma.contentItem.findMany({
      where: { brandId: salonBrand.brand.id },
      take: 4,
    });
    const levels = ["NO_MANUAL_HELP", "LIGHT_EDIT", "OPERATOR_EDIT", "NO_MANUAL_HELP"] as const;
    const verdicts = ["USE_AS_IS", "MINOR_EDIT", "MAJOR_EDIT", "USE_AS_IS"] as const;
    for (const [i, c] of salonContent.entries()) {
      await prisma.contentItem.update({
        where: { id: c.id },
        data: {
          supportIntensity: levels[i % levels.length],
          verdict: verdicts[i % verdicts.length],
          verdictReasons: i === 2 ? ["HOOK", "GENERIC"] : [],
          verdictAt: daysAgo(5),
          verdictById: owner.id,
        },
      });
    }
  }

  // The creator demo workspace, in the same organization so one demo login sees both products.
  log("seeding the creator workspace");
  const creator = await seedCreatorDemo({
    ownerId: owner.id,
    editorId: editor.id,
    organizationId: org.id,
  });
  log(`creator: ${creator.opportunities} ideas, ${creator.published} published`);

  await prisma.featureFlag.createMany({
    data: [
      {
        key: "generative_video",
        enabled: false,
        description: "Allow GENERATIVE_VIDEO format when provider keys exist",
      },
      {
        key: "whatsapp_digest",
        enabled: true,
        description: "Send daily WhatsApp opportunity digests",
      },
      {
        key: "competitor_live_sync",
        enabled: false,
        description: "Use Graph API business discovery for competitor posts",
      },
      {
        key: "multi_touch_attribution",
        enabled: false,
        description: "Show linear multi-touch model in revenue reports",
      },
    ],
    skipDuplicates: true,
  });

  await prisma.auditLog.create({
    data: {
      organizationId: org.id,
      userId: owner.id,
      action: "seed.demo",
      metadata: { brands: brands.length } as Prisma.InputJsonValue,
    },
  });
  log("done");
  return { org, owner, brands: brands.map((b) => b.brand) };
}
