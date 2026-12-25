import { z } from "zod";
import { confirmRazorpayPayment } from "@growthos/core";
import { ok, parseBody, withAuth } from "@/lib/api";

/** Razorpay Checkout posts its success payload here; the signed webhook remains the backstop. */
export const POST = withAuth(async ({ req, user }) => {
  const body = await parseBody(
    req,
    z.object({
      razorpay_order_id: z.string().min(1),
      razorpay_payment_id: z.string().min(1),
      razorpay_signature: z.string().min(1),
    }),
  );
  return ok(
    await confirmRazorpayPayment(user.id, {
      orderId: body.razorpay_order_id,
      paymentId: body.razorpay_payment_id,
      signature: body.razorpay_signature,
    }),
  );
});
