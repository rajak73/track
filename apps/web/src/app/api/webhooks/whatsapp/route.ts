import { NextResponse, type NextRequest } from "next/server";
import { handleInboundWhatsApp } from "@growthos/core";
import { parseJsonBody } from "@growthos/shared";
import { fail, ok } from "@/lib/api";

/** Meta webhook verification handshake. */
export function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (
    sp.get("hub.mode") === "subscribe" &&
    sp.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN &&
    process.env.WHATSAPP_VERIFY_TOKEN
  )
    return new NextResponse(sp.get("hub.challenge") ?? "", { status: 200 });
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();
    const results = await handleInboundWhatsApp(
      parseJsonBody(raw || "{}"),
      raw,
      req.headers.get("x-hub-signature-256"),
    );
    return ok(results);
  } catch (err) {
    return fail(err);
  }
}
