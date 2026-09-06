import { prisma } from "@growthos/db";
import { getWhatsAppProvider } from "@growthos/integrations";
import { REJECTION_REASON_LABELS } from "@growthos/shared";

/**
 * Sends the daily digest: "N trends are rising for <industry> in <city>. I prepared M content ideas."
 * Each idea gets numbered so the owner can reply "approve 2" / "reject 3 too generic" or tap buttons.
 */
export async function sendOpportunityDigest(brandId: string, toNumber?: string) {
  const brand = await prisma.brand.findUniqueOrThrow({
    where: { id: brandId },
    include: { brain: true },
  });
  const to = toNumber ?? brand.brain?.whatsappLink?.replace(/\D/g, "") ?? "";
  if (!to) return null;
  const opps = await prisma.contentOpportunity.findMany({
    where: { brandId, status: "PROPOSED" },
    orderBy: { createdAt: "desc" },
    take: 4,
    include: { trend: true },
  });
  if (!opps.length) return null;
  const rising = await prisma.trendBrandScore.count({
    where: {
      brandId,
      overall: { gte: 55 },
      trend: { trendStatus: { in: ["RISING", "HOT", "EMERGING"] } },
    },
  });
  const lines = opps.map(
    (o, i) =>
      `${i + 1}. ${o.hook}\n   ${o.format.replace(/_/g, " ").toLowerCase()} · ${o.language} · ~${o.estimatedCredits} credits`,
  );
  const body = `${rising} trends are rising for ${brand.industry} businesses${brand.city ? ` in ${brand.city}` : ""} today. I prepared ${opps.length} content ideas for ${brand.name}:\n\n${lines.join("\n")}\n\nReply "approve 1", "reject 2 too generic" or "edit 3 <note>".`;
  const provider = getWhatsAppProvider();
  const res = await provider.send({
    to,
    body,
    buttons: opps.slice(0, 3).map((o, i) => ({ id: `approve:${o.id}`, title: `Approve ${i + 1}` })),
  });
  return prisma.whatsAppMessage.create({
    data: {
      brandId,
      direction: "OUTBOUND",
      fromNumber: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "mock-business",
      toNumber: to,
      templateName: "opportunity_digest",
      body,
      payload: { opportunityIds: opps.map((o) => o.id) },
      status: res.status,
      externalId: res.externalId,
      relatedIds: opps.map((o) => o.id),
      providerKind: provider.name.toUpperCase(),
    },
  });
}

const REASON_KEYWORDS: [RegExp, keyof typeof REJECTION_REASON_LABELS][] = [
  [/not my brand|off brand/i, "NOT_MY_BRAND"],
  [/bad trend|weak trend/i, "BAD_TREND"],
  [/wrong audience/i, "WRONG_AUDIENCE"],
  [/generic|boring/i, "TOO_GENERIC"],
  [/already|used|done/i, "ALREADY_USED"],
  [/risky|unsafe|controvers/i, "TOO_RISKY"],
  [/tone|voice/i, "WRONG_TONE"],
];

export interface ParsedCommand {
  action: "APPROVE" | "REJECT" | "EDIT";
  index?: number;
  opportunityId?: string;
  note?: string;
}

export function parseCommand(text: string, buttonId?: string): ParsedCommand | null {
  if (buttonId) {
    const [action, id] = buttonId.split(":");
    if ((action === "approve" || action === "reject" || action === "edit") && id)
      return { action: action.toUpperCase() as ParsedCommand["action"], opportunityId: id };
  }
  const m = text.trim().match(/^(approve|reject|edit|ok|yes|no)\s*(\d+)?\s*(.*)$/i);
  if (!m) return null;
  const verb = m[1]!.toLowerCase();
  const action =
    verb === "approve" || verb === "ok" || verb === "yes"
      ? "APPROVE"
      : verb === "reject" || verb === "no"
        ? "REJECT"
        : "EDIT";
  return { action, index: m[2] ? Number(m[2]) : undefined, note: m[3]?.trim() || undefined };
}

/** Handles an inbound WhatsApp payload: stores message, resolves the referenced opportunity, applies decision. */
export async function handleInboundWhatsApp(
  payload: unknown,
  rawBody?: string,
  signature?: string | null,
) {
  const provider = getWhatsAppProvider();
  if (
    provider.name === "cloud" &&
    rawBody !== undefined &&
    !provider.verifySignature(rawBody, signature ?? null)
  )
    throw new Error("Invalid WhatsApp signature");
  const messages = provider.parseInbound(payload);
  const results = [];
  for (const msg of messages) {
    const lastDigest = await prisma.whatsAppMessage.findFirst({
      where: { direction: "OUTBOUND", toNumber: msg.from, templateName: "opportunity_digest" },
      orderBy: { createdAt: "desc" },
    });
    const brandId =
      lastDigest?.brandId ??
      (
        await prisma.brandBrain.findFirst({
          where: { whatsappLink: { contains: msg.from.slice(-10) } },
        })
      )?.brandId;
    if (!brandId) {
      results.push({ from: msg.from, handled: false, reason: "no brand mapped to number" });
      continue;
    }
    const stored = await prisma.whatsAppMessage.upsert({
      where: { externalId: msg.externalId },
      update: {},
      create: {
        brandId,
        direction: "INBOUND",
        fromNumber: msg.from,
        toNumber: msg.to,
        body: msg.text,
        payload: { buttonId: msg.buttonId ?? null },
        status: "RECEIVED",
        externalId: msg.externalId,
        providerKind: provider.name.toUpperCase(),
      },
    });
    if (stored.status === "PROCESSED") {
      results.push({ from: msg.from, handled: true, duplicate: true });
      continue;
    }
    const cmd = parseCommand(msg.text, msg.buttonId);
    if (!cmd) {
      results.push({ from: msg.from, handled: false, reason: "unrecognised command" });
      continue;
    }
    let opportunityId = cmd.opportunityId;
    if (!opportunityId && cmd.index && lastDigest)
      opportunityId = lastDigest.relatedIds[cmd.index - 1];
    if (!opportunityId) {
      results.push({ from: msg.from, handled: false, reason: "could not resolve idea number" });
      continue;
    }
    const opp = await prisma.contentOpportunity.findFirst({
      where: { id: opportunityId, brandId },
    });
    if (!opp) {
      results.push({ from: msg.from, handled: false, reason: "opportunity not found" });
      continue;
    }
    const reason = cmd.note
      ? (REASON_KEYWORDS.find(([re]) => re.test(cmd.note!))?.[1] ?? "OTHER")
      : "OTHER";
    await prisma.contentOpportunity.update({
      where: { id: opp.id },
      data: {
        status:
          cmd.action === "APPROVE"
            ? "APPROVED"
            : cmd.action === "REJECT"
              ? "REJECTED"
              : "EDIT_REQUESTED",
        decidedAt: new Date(),
        decisionNote: cmd.note ? `WhatsApp: ${cmd.note}` : "Decided via WhatsApp",
        rejectionReason: cmd.action === "REJECT" ? reason : null,
        source: "WHATSAPP",
      },
    });
    await prisma.whatsAppMessage.update({
      where: { id: stored.id },
      data: { status: "PROCESSED" },
    });
    const reply =
      cmd.action === "APPROVE"
        ? `✅ Approved "${opp.hook.slice(0, 60)}". Generating a preview now.`
        : cmd.action === "REJECT"
          ? `👍 Noted. I'll avoid ${REJECTION_REASON_LABELS[reason].toLowerCase()} ideas like that.`
          : `✏️ Got it. I'll revise "${opp.hook.slice(0, 40)}" with your note.`;
    const sent = await provider.send({ to: msg.from, body: reply });
    await prisma.whatsAppMessage.create({
      data: {
        brandId,
        direction: "OUTBOUND",
        fromNumber: msg.to || "mock-business",
        toNumber: msg.from,
        body: reply,
        status: sent.status,
        externalId: sent.externalId,
        relatedIds: [opp.id],
        providerKind: provider.name.toUpperCase(),
      },
    });
    results.push({ from: msg.from, handled: true, action: cmd.action, opportunityId: opp.id });
  }
  return results;
}
