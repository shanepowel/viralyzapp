import { afterEach, describe, expect, it } from "vitest";
import { assertProductionSecrets, creditPricePerVariant } from "@/lib/env";

describe("creditPricePerVariant", () => {
  const original = process.env.CREDIT_PRICE_PER_VARIANT;
  afterEach(() => {
    if (original === undefined) delete process.env.CREDIT_PRICE_PER_VARIANT;
    else process.env.CREDIT_PRICE_PER_VARIANT = original;
  });

  it("defaults to 1 when unset", () => {
    delete process.env.CREDIT_PRICE_PER_VARIANT;
    expect(creditPricePerVariant()).toBe(1);
  });

  it("reads a positive integer", () => {
    process.env.CREDIT_PRICE_PER_VARIANT = "4";
    expect(creditPricePerVariant()).toBe(4);
  });

  it.each(["0", "-2", "1.5", "abc"])("throws on %s instead of charging it", (value) => {
    process.env.CREDIT_PRICE_PER_VARIANT = value;
    expect(() => creditPricePerVariant()).toThrow();
  });
});

describe("assertProductionSecrets", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  function boot(env: Record<string, string | undefined>) {
    process.env = { ...saved, NODE_ENV: "production", SESSION_SECRET: undefined, OAUTH_STATE_SECRET: undefined, ...env };
    return () => assertProductionSecrets();
  }

  it("passes with a long session secret", () => {
    expect(boot({ SESSION_SECRET: "x".repeat(48) })).not.toThrow();
  });

  it("accepts the legacy OAUTH_STATE_SECRET as the session secret", () => {
    expect(boot({ OAUTH_STATE_SECRET: "y".repeat(48) })).not.toThrow();
  });

  it("refuses a missing secret", () => {
    expect(boot({})).toThrow(/Missing: SESSION_SECRET/);
  });

  it("refuses the dev placeholder the session cookie falls back to", () => {
    expect(boot({ SESSION_SECRET: "viralyz-dev-session-secret-change-me" })).toThrow(/placeholder/);
  });

  it("refuses a short secret", () => {
    expect(boot({ SESSION_SECRET: "short" })).toThrow(/shorter than 32/);
  });
});
