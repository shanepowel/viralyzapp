import { NextResponse } from "next/server";
import { hasRedis, hasResend, hasS3, isClerkEnabled, isInviteOnly } from "@/lib/env";
import { queueBackend } from "@/lib/queue";
import { storageBackend } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** Public adapter status — which production backends are active. */
export async function GET() {
  return NextResponse.json({
    storage: storageBackend(),
    queue: queueBackend(),
    redis: hasRedis(),
    s3: hasS3(),
    clerk: isClerkEnabled(),
    resend: hasResend(),
    inviteOnly: isInviteOnly(),
  });
}
