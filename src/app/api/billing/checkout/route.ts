import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api";
import { createCheckout, paymentsEnabled } from "@/lib/billing";
import { appUrl, creditPricePerVariant } from "@/lib/env";
import { findPack } from "@/lib/pricing";

export const dynamic = "force-dynamic";

/**
 * Starts a Stripe Checkout for one credit pack. Takes a plain form post
 * (packId) from the Account page and answers with a 303 to Stripe, so the
 * page needs no client script.
 */
export async function POST(req: Request) {
  const auth = await requireApiSession();
  if (auth.error) return auth.error;

  if (!paymentsEnabled()) {
    return NextResponse.json({ error: "payments_unavailable" }, { status: 503 });
  }

  const form = await req.formData().catch(() => null);
  const packId = form?.get("packId");
  const pack = typeof packId === "string" ? findPack(packId, creditPricePerVariant()) : null;
  if (!pack) {
    return NextResponse.json({ error: "Unknown credit pack" }, { status: 400 });
  }

  try {
    const url = await createCheckout({ id: auth.user.id, email: auth.user.email }, pack);
    return NextResponse.redirect(url, 303);
  } catch (err) {
    console.error("[billing] checkout failed", err);
    return NextResponse.redirect(`${appUrl()}/account?purchase=error#credits`, 303);
  }
}
