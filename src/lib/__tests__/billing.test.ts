import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fulfilCheckout } from "@/lib/billing";
import { balance, history } from "@/lib/credits";
import { prisma } from "@/lib/prisma";

let userId: string;

beforeEach(async () => {
  const id = randomUUID().slice(0, 8);
  const user = await prisma.user.create({
    data: { email: `billing-${id}@test.local`, name: "Buyer", handle: `billing-${id}` },
  });
  userId = user.id;
});

afterEach(async () => {
  await prisma.user.delete({ where: { id: userId } }).catch(() => {});
});

function session(overrides: Partial<Parameters<typeof fulfilCheckout>[0]> = {}) {
  return {
    id: `cs_test_${randomUUID()}`,
    payment_status: "paid" as const,
    client_reference_id: userId,
    amount_total: 1510,
    metadata: { userId, packId: "growth", credits: "200" },
    ...overrides,
  };
}

describe("fulfilCheckout", () => {
  it("credits a paid session once, however many times it is called", async () => {
    const s = session();
    expect(await fulfilCheckout(s)).toBe("credited");
    expect(await fulfilCheckout(s)).toBe("already_credited");
    expect(await balance(userId)).toBe(200);
    const [entry] = await history(userId);
    expect(entry).toMatchObject({ kind: "purchase", delta: 200, note: "Bought Growth pack (£15.10)" });
  });

  it("does nothing for an unpaid session", async () => {
    expect(await fulfilCheckout(session({ payment_status: "unpaid" }))).toBe("unpaid");
    expect(await balance(userId)).toBe(0);
  });

  it("refuses a session whose metadata doesn't match its buyer", async () => {
    const s = session({ client_reference_id: "someone-else" });
    expect(await fulfilCheckout(s)).toBe("invalid");
    expect(await fulfilCheckout(session({ metadata: { userId, credits: "0" } }))).toBe("invalid");
    expect(await balance(userId)).toBe(0);
  });
});
