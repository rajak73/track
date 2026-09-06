import type { NextRequest } from "next/server";
import { handleRazorpayWebhook } from "@growthos/core";
import { fail, ok } from "@/lib/api";

export async function POST(req: NextRequest) {
  try {
    const raw = await req.text();
    return ok(await handleRazorpayWebhook(raw, req.headers.get("x-razorpay-signature")));
  } catch (err) {
    return fail(err);
  }
}
