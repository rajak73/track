import { z } from "zod";
import { markConversionPaid } from "@growthos/core";
import { PAYMENT_METHODS } from "@growthos/shared";
import { ok, parseBody, withAuth } from "@/lib/api";

/**
 * Records payment against a booking taken earlier (§25/§26).
 *
 * A salon takes the appointment on Tuesday and the money on Saturday. Without this the owner
 * could record the booking and then had no way, anywhere in the product, to say it was paid.
 */
const schema = z.object({
  amount: z.number().positive(),
  currency: z.string().length(3).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  paymentReference: z.string().max(120).optional(),
  occurredAt: z.string().optional(),
});

export const POST = withAuth<{ brandId: string; conversionId: string }>(
  async ({ req, user, params }) => {
    const body = await parseBody(req, schema);
    const event = await markConversionPaid(user.id, params.brandId, params.conversionId, {
      amount: body.amount,
      currency: body.currency,
      paymentMethod: body.paymentMethod,
      paymentReference: body.paymentReference,
      occurredAt: body.occurredAt ? new Date(body.occurredAt) : undefined,
    });
    return ok({ id: event.id, amount: Number(event.amount) }, { status: 201 });
  },
);
