import { describe, expect, it } from "vitest";
import {
  COST_BREAKDOWN_USD,
  MARKUP,
  STRIPE_FIXED_PENCE,
  STRIPE_PERCENT,
  VARIANT_COST_USD,
  costPerCreditPence,
  creditPacks,
  findPack,
  packPricePence,
} from "@/lib/pricing";

const RATE = 1.2932;

describe("pricing", () => {
  it("costs one variant at its upper bound", () => {
    expect(COST_BREAKDOWN_USD.copy).toBeCloseTo(0.0087, 6);
    expect(COST_BREAKDOWN_USD.hookCheck).toBeCloseTo(0.0023, 6);
    expect(COST_BREAKDOWN_USD.image).toBeCloseTo(0.009, 6);
    expect(COST_BREAKDOWN_USD.rewrites).toBeCloseTo(0.033, 6);
    expect(VARIANT_COST_USD).toBeCloseTo(0.053, 6);
  });

  it("leaves at least a 75% markup on cost after Stripe's fee", () => {
    for (const credits of [50, 200, 1000]) {
      const price = packPricePence(credits, 1, RATE);
      const cost = credits * costPerCreditPence(1, RATE) + STRIPE_FIXED_PENCE + price * STRIPE_PERCENT;
      expect(price / cost).toBeGreaterThanOrEqual(1 + MARKUP);
      // Rounded up to the penny, never more.
      expect(price / cost).toBeLessThan(1 + MARKUP + 0.01);
    }
  });

  it("halves the cost per credit when a variant costs two credits", () => {
    expect(costPerCreditPence(2, RATE)).toBeCloseTo(costPerCreditPence(1, RATE) / 2, 9);
  });

  it("prices the packs the marketing site shows", () => {
    expect(creditPacks(1).map((p) => [p.id, p.credits])).toEqual([
      ["starter", 50],
      ["growth", 200],
      ["scale", 1000],
    ]);
    expect([50, 200, 1000].map((n) => packPricePence(n, 1, RATE))).toEqual([405, 1510, 7402]);
  });

  it("finds a pack by id and rejects unknown ones", () => {
    expect(findPack("growth", 1)?.credits).toBe(200);
    expect(findPack("free", 1)).toBeNull();
  });
});
