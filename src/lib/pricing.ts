/**
 * What a credit costs the platform, and what we sell it for.
 *
 * Shane's rule (2026-12-12): sell credits at what they cost the platform
 * plus a 75% markup. Every number below is an upper bound, so the real
 * margin is 75% or better, never worse:
 *
 * - Tokens are costed at each call's max_tokens, not at what a typical
 *   reply uses.
 * - The image is costed at the largest placement (9:16, 1080x1920, 2.07MP)
 *   with megapixels rounded up, because fal doesn't say how it rounds.
 * - One credit also buys up to three free wording rewrites (fix.ts,
 *   MAX_CHECKS_PER_AD = 4), and each rewrite runs the copy model and the
 *   hook check again, so those are in the cost too.
 * - Stripe's fee on the purchase itself is part of the cost of a pack.
 *
 * Not costed: hosting, storage, the database, and attempts that fail and
 * are refunded. Those are overheads, not per-credit costs.
 *
 * Sources, checked 2026-12-12:
 * - Claude Sonnet 5.5: $2 input / $10 output per million tokens.
 * - fal-ai/flux/schnell: $0.003 per megapixel (fal.ai model page).
 * - Stripe UK, standard UK cards: 1.5% + 20p (stripe.com/gb/pricing).
 * - USD per GBP: 1.2932 (Bank of England, 10 Dec 2026). Override with USD_PER_GBP.
 *
 * The marketing site (shanepowel/viralyz apps/web/lib/site.ts creditPacks)
 * copies the pack prices this file produces. Keep them in step.
 */

const SONNET_INPUT_USD_PER_TOKEN = 2 / 1_000_000;
const SONNET_OUTPUT_USD_PER_TOKEN = 10 / 1_000_000;

/** copy.ts: prompt plus JSON schema in, max_tokens 750 out. */
const COPY_CALL_USD = 600 * SONNET_INPUT_USD_PER_TOKEN + 750 * SONNET_OUTPUT_USD_PER_TOKEN;
/** preflight/model-factor.ts: rubric plus headline in, max_tokens 200 out. */
const HOOK_CALL_USD = 150 * SONNET_INPUT_USD_PER_TOKEN + 200 * SONNET_OUTPUT_USD_PER_TOKEN;
/** fal FLUX.1 [schnell] at $0.003/MP; 1080x1920 = 2.07MP, rounded up to 3MP. */
const IMAGE_USD = 3 * 0.003;
/** Rewrites one credit allows after the first check (fix.ts MAX_CHECKS_PER_AD - 1). */
const FREE_REWRITES = 3;

export const COST_BREAKDOWN_USD = {
  copy: COPY_CALL_USD,
  hookCheck: HOOK_CALL_USD,
  image: IMAGE_USD,
  rewrites: FREE_REWRITES * (COPY_CALL_USD + HOOK_CALL_USD),
} as const;

/** Upper-bound provider cost of one generated variant, in USD. */
export const VARIANT_COST_USD =
  COST_BREAKDOWN_USD.copy + COST_BREAKDOWN_USD.hookCheck + COST_BREAKDOWN_USD.image + COST_BREAKDOWN_USD.rewrites;

export const MARKUP = 0.75;

/** Stripe UK standard card fee. */
export const STRIPE_PERCENT = 0.015;
export const STRIPE_FIXED_PENCE = 20;

const DEFAULT_USD_PER_GBP = 1.2932;

export function usdPerGbp(): number {
  const raw = Number(process.env.USD_PER_GBP?.trim());
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_USD_PER_GBP;
}

/** Platform cost of one credit in pence, given how many credits one variant costs. */
export function costPerCreditPence(creditsPerVariant: number, rate = usdPerGbp()): number {
  return ((VARIANT_COST_USD / rate) * 100) / creditsPerVariant;
}

/**
 * Pack price in pence: (credits' cost + Stripe's fee) x 1.75, rounded up to
 * the penny. Stripe's percentage is taken from the price itself, so it is
 * solved for rather than estimated.
 */
export function packPricePence(credits: number, creditsPerVariant: number, rate = usdPerGbp()): number {
  const base = credits * costPerCreditPence(creditsPerVariant, rate) + STRIPE_FIXED_PENCE;
  return Math.ceil(((1 + MARKUP) * base) / (1 - (1 + MARKUP) * STRIPE_PERCENT));
}

export type CreditPack = { id: string; name: string; credits: number; pricePence: number };

const PACKS = [
  { id: "starter", name: "Starter", credits: 50 },
  { id: "growth", name: "Growth", credits: 200 },
  { id: "scale", name: "Scale", credits: 1000 },
] as const;

export type PackId = (typeof PACKS)[number]["id"];

export function creditPacks(creditsPerVariant: number): CreditPack[] {
  return PACKS.map((p) => ({ ...p, pricePence: packPricePence(p.credits, creditsPerVariant) }));
}

export function findPack(id: string, creditsPerVariant: number): CreditPack | null {
  return creditPacks(creditsPerVariant).find((p) => p.id === id) ?? null;
}

export function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
