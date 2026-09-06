import { NextResponse, type NextRequest } from "next/server";
import { recordClick, resolveWhatsappClick } from "@growthos/core";
import { clientIp, rateLimit } from "@/lib/api";

/** Tracking redirect: records a click (with a visitor cookie) and redirects to the destination. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  if (!/^[a-z0-9]{4,32}$/i.test(code)) return new NextResponse("Not found", { status: 404 });
  if (!(await rateLimit(`click:${clientIp(req)}`, 300)))
    return new NextResponse("Slow down", { status: 429 });
  const existing = req.cookies.get("gos_vid")?.value;
  // WhatsApp clicks go through the attribution bridge: the touch is committed before the
  // redirect and the prefilled message carries a reference the salon can quote (BR-017).
  const wa = await resolveWhatsappClick(code, {
    visitorId: existing,
    ip: clientIp(req),
    userAgent: req.headers.get("user-agent") ?? undefined,
    referrer: req.headers.get("referer") ?? undefined,
  });
  if (wa) {
    const res = NextResponse.redirect(wa.destination, 302);
    if (!existing)
      res.cookies.set("gos_vid", wa.visitorId, {
        maxAge: 60 * 60 * 24 * 180,
        sameSite: "lax",
        path: "/",
        httpOnly: true,
      });
    return res;
  }
  const r = await recordClick(code, {
    visitorId: existing,
    ip: clientIp(req),
    userAgent: req.headers.get("user-agent") ?? undefined,
    referrer: req.headers.get("referer") ?? undefined,
  });
  if (!r) return new NextResponse("Link not found", { status: 404 });
  let dest = r.link.destinationUrl;
  if (!/^https?:\/\//.test(dest)) dest = `https://${dest}`;
  const res = NextResponse.redirect(dest, 302);
  if (!existing)
    res.cookies.set("gos_vid", r.visitorId, {
      maxAge: 60 * 60 * 24 * 180,
      sameSite: "lax",
      path: "/",
      httpOnly: true,
    });
  return res;
}
