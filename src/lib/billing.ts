import Stripe from "stripe";
import { purchase } from "@/lib/credits";
import { appUrl, creditPricePerVariant } from "@/lib/env";
import { findPack, type CreditPack } from "@/lib/pricing";

/** Payments are on only when both Stripe secrets are set. */
export function paymentsEnabled(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

let client: Stripe | null = null;

export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(key);
  return client;
}

export async function createCheckout(
  user: { id: string; email: string },
  pack: CreditPack,
  api: Pick<Stripe, "checkout"> = stripe(),
): Promise<string> {
  const base = appUrl();
  const session = await api.checkout.sessions.create({
    mode: "payment",
    client_reference_id: user.id,
    customer_email: user.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "gbp",
          unit_amount: pack.pricePence,
          product_data: { name: `Viralyz ${pack.name}: ${pack.credits} credits` },
        },
      },
    ],
    metadata: { userId: user.id, packId: pack.id, credits: String(pack.credits) },
    success_url: `${base}/account?purchase={CHECKOUT_SESSION_ID}#credits`,
    cancel_url: `${base}/account?purchase=cancelled#credits`,
  });
  if (!session.url) throw new Error("Stripe returned a Checkout Session without a url");
  return session.url;
}

export type FulfilResult = "credited" | "already_credited" | "unpaid" | "invalid";

/**
 * Adds a paid Checkout Session's credits to the buyer's ledger. Safe to call
 * more than once for the same session: the ledger's unique (refId, kind)
 * makes every call after the first a no-op.
 */
export async function fulfilCheckout(
  session: Pick<Stripe.Checkout.Session, "id" | "payment_status" | "metadata" | "client_reference_id" | "amount_total">,
): Promise<FulfilResult> {
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return "unpaid";
  const userId = session.metadata?.userId;
  const credits = Number(session.metadata?.credits);
  if (!userId || userId !== session.client_reference_id || !Number.isInteger(credits) || credits <= 0) {
    return "invalid";
  }
  const pack = session.metadata?.packId ? findPack(session.metadata.packId, creditPricePerVariant()) : null;
  const note = `Bought ${pack?.name ?? "credit"} pack${session.amount_total != null ? ` (£${(session.amount_total / 100).toFixed(2)})` : ""}`;
  return (await purchase(userId, credits, session.id, note)) ? "credited" : "already_credited";
}
