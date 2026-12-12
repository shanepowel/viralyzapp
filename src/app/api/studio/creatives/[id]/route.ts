import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api";
import { continueCreative } from "@/lib/generation";
import { balance } from "@/lib/credits";
import { prisma } from "@/lib/prisma";
import { scheduleCreative } from "@/lib/schedule-creative";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const auth = await requireApiSession();
  if (auth.error) return auth.error;

  const { id } = await params;
  const owned = await prisma.creative.findFirst({
    where: { id, userId: auth.session.userId },
    select: { id: true },
  });
  if (!owned) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await continueCreative(id, new Date(), scheduleCreative);
  const creative = await prisma.creative.findFirst({
    where: { id, userId: auth.session.userId },
    include: { checks: { orderBy: { computedAt: "desc" }, take: 1 } },
  });
  if (!creative) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // A settled ad may have refunded its credit, so send the balance the shell should show.
  const settled = creative.status === "ready" || creative.status === "failed";
  if (!settled) return NextResponse.json({ creative });
  const balanceAt = Date.now();
  const latest = await balance(auth.session.userId).catch(() => undefined);
  return NextResponse.json({ creative, balance: latest, balanceAt });
}
