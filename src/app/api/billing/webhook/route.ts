import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { fulfilCheckout, paymentsEnabled, stripe } from "@/lib/billing";

export const dynamic = "force-dynamic";

/**
 * Stripe webhook. Point an endpoint at /api/billing/webhook with the
 * checkout.session.completed and checkout.session.async_payment_succeeded
 * events, and put its signing secret in STRIPE_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  if (!paymentsEnabled()) {
    return NextResponse.json({ error: "payments_unavailable" }, { status: 503 });
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(
      await req.text(),
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!.trim(),
    );
  } catch {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const result = await fulfilCheckout(event.data.object);
    if (result === "invalid") {
      console.error("[billing] checkout session without a valid user or credit count", event.data.object.id);
    }
  }

  return NextResponse.json({ received: true });
}
