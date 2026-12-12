/**
 * Runs once at server startup (Next.js instrumentation hook).
 *
 * Fails the boot rather than letting production run with placeholder signing secrets.
 * A weak SESSION_SECRET means session cookies can be forged.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { assertProductionSecrets } = await import("@/lib/env");
  assertProductionSecrets();
}
