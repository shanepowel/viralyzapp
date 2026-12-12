/** Feature flags / env helpers for scale + SSO. */

import { configuredSessionSecret, DEFAULT_DEV_SECRET } from "@/lib/session-cookie";

export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function isClerkEnabled() {
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() &&
      process.env.CLERK_SECRET_KEY?.trim(),
  );
}

export function isInviteOnly() {
  const v = (process.env.INVITE_ONLY || "true").toLowerCase();
  return v !== "false" && v !== "0";
}

export function hasResend() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function hasRedis() {
  return Boolean(process.env.REDIS_URL?.trim());
}

export function hasS3() {
  return Boolean(
    process.env.S3_BUCKET?.trim() &&
      process.env.S3_ACCESS_KEY?.trim() &&
      process.env.S3_SECRET_KEY?.trim(),
  );
}

/** Vercel Blob. Used when S3 is unset so uploads survive a serverless restart. */
export function hasBlob() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

export function hasAnthropic() {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export function metaAdLibraryToken(): string | null {
  return process.env.META_AD_LIBRARY_TOKEN?.trim() || null;
}

/** Off by default — only on after legal review of a vendor feed's scraping/terms risk. */
export function isVendorAdsEnabled() {
  const v = (process.env.FEATURE_VENDOR_ADS || "false").toLowerCase();
  return v === "true" || v === "1";
}

/** Only one provider is wired up today (fal.ai); this stays forward-compatible with more. */
export function imageProviderName(): string {
  return (process.env.IMAGE_PROVIDER || "fal").trim().toLowerCase();
}

export function hasImageProvider() {
  return Boolean(process.env.FAL_KEY?.trim());
}

/**
 * Credits charged per generated variant (provider cost x margin, set per
 * deployment). Defaults to 1; anything that isn't a positive integer is a
 * misconfiguration and throws rather than silently charging 0 or a fraction.
 */
export function creditPricePerVariant(): number {
  const raw = process.env.CREDIT_PRICE_PER_VARIANT?.trim();
  if (!raw) return 1;
  const price = Number(raw);
  if (!Number.isInteger(price) || price <= 0) {
    throw new Error(`CREDIT_PRICE_PER_VARIANT must be a positive integer, got "${raw}"`);
  }
  return price;
}

/** Placeholder values that must never sign anything in production. */
const PLACEHOLDER_SECRETS = new Set([DEFAULT_DEV_SECRET, "change-me-in-production"]);

/**
 * Fail fast at boot rather than silently signing with a public default.
 * Called from instrumentation.ts.
 */
export function assertProductionSecrets() {
  if (process.env.NODE_ENV !== "production") return;

  const missing: string[] = [];
  const weak: string[] = [];

  const session = configuredSessionSecret();

  if (!session) {
    missing.push("SESSION_SECRET");
  } else if (PLACEHOLDER_SECRETS.has(session)) {
    weak.push("SESSION_SECRET is set to a known placeholder");
  } else if (session.length < 32) {
    weak.push("SESSION_SECRET is shorter than 32 characters");
  }

  if (missing.length || weak.length) {
    throw new Error(
      [
        "Refusing to start in production with unsafe secrets.",
        missing.length ? `Missing: ${missing.join(", ")}.` : "",
        weak.length ? `Weak: ${weak.join("; ")}.` : "",
        "Generate with: openssl rand -base64 48",
      ]
        .filter(Boolean)
        .join(" "),
    );
  }
}

/** One-click demo sign-in. Off unless explicitly enabled. */
export function isDemoLoginEnabled() {
  const v = (process.env.DEMO_LOGIN || "false").toLowerCase();
  return v === "true" || v === "1";
}

export function demoLoginEmail() {
  return (process.env.DEMO_LOGIN_EMAIL || "demo@viralyz.com").trim().toLowerCase();
}

export function resendFrom() {
  return process.env.RESEND_FROM || "Viralyz <onboarding@resend.dev>";
}

/**
 * Emails auto-granted admin on SSO link/create. Empty by default — previously this
 * fell back to a demo address, which silently granted admin to anyone who could
 * authenticate as it.
 */
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string) {
  return adminEmails().includes(email.toLowerCase());
}
