import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { parseSession } from "@/lib/session-cookie";

const AUTH_COOKIE = "viralyz_session";
const clerkEnabled = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() &&
    process.env.CLERK_SECRET_KEY?.trim(),
);

const isPublicRoute = createRouteMatcher([
  "/",
  "/login(.*)",
  "/waitlist(.*)",
  "/claim-invite(.*)",
  "/kit/(.*)",
  "/api/login",
  "/api/logout",
  "/api/signup",
  "/api/auth(.*)",
  "/api/health",
  "/api/waitlist",
  "/api/password-reset(.*)",
  "/api/claim-invite",
  "/api/cron/(.*)",
  "/api/webhooks/clerk",
  "/api/billing/webhook",
  "/api/platforms/oauth/(.*)/callback",
  "/sign-in(.*)",
  "/sign-up(.*)",
]);

function unauthorized(req: NextRequest, pathname: string) {
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("next", pathname);
  const res = NextResponse.redirect(url);
  // Clear a tampered or expired cookie so the client isn't stuck in a redirect loop.
  res.cookies.set(AUTH_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}

async function legacyMiddleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/waitlist") ||
    pathname.startsWith("/claim-invite") ||
    pathname.startsWith("/kit/") ||
    pathname.startsWith("/api/login") ||
    pathname.startsWith("/api/logout") ||
    pathname.startsWith("/api/signup") ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/health" ||
    pathname === "/api/waitlist" ||
    pathname === "/api/claim-invite" ||
    pathname.startsWith("/api/password-reset") ||
    pathname.startsWith("/api/cron/") ||
    pathname === "/api/billing/webhook" ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/uploads/") ||
    pathname === "/favicon.ico" ||
    (pathname.startsWith("/api/platforms/oauth/") && pathname.endsWith("/callback")) ||
    /\.(svg|png|jpg|jpeg|gif|webp|ico)$/.test(pathname)
  ) {
    return NextResponse.next();
  }

  // Verify the signature here, not just presence. Route handlers re-verify via
  // resolveAppUser(); this is the cheap first gate.
  const session = await parseSession(req.cookies.get(AUTH_COOKIE)?.value);
  if (!session) return unauthorized(req, pathname);

  return NextResponse.next();
}

const withClerk = clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) return;
  const { userId } = await auth();
  if (userId) return;
  // Email/password sessions stay valid after Clerk is switched on.
  const session = await parseSession(req.cookies.get(AUTH_COOKIE)?.value);
  if (session) return;
  return unauthorized(req, req.nextUrl.pathname);
});

export default clerkEnabled ? withClerk : legacyMiddleware;

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\..*).*)"],
};
