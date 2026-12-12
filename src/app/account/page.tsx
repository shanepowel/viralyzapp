import Link from "next/link";
import { redirect } from "next/navigation";
import { AppPage } from "@/components/shell/AppPage";
import { buttonClasses } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { balance, history } from "@/lib/credits";
import { fulfilCheckout, paymentsEnabled, stripe } from "@/lib/billing";
import { creditPricePerVariant } from "@/lib/env";
import { creditPacks, formatPence } from "@/lib/pricing";
import { resolveAppUser } from "@/lib/users";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account" };

function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : String(delta);
}

type Props = { searchParams: Promise<{ purchase?: string | string[] }> };

type PurchaseNotice = { tone: "pass" | "muted" | "warn"; text: string } | null;

/**
 * Stripe sends the buyer back with the Checkout Session id. Crediting here
 * as well as in the webhook means the new balance shows straight away even
 * when the webhook is a few seconds behind; the ledger makes the second
 * credit a no-op.
 */
async function purchaseNotice(param: string | undefined, userId: string): Promise<PurchaseNotice> {
  if (!param) return null;
  if (param === "cancelled") return { tone: "muted", text: "Checkout cancelled. You weren't charged." };
  if (param === "error") return { tone: "warn", text: "We couldn't start checkout. Try again, or write to hello@viralyz.com." };
  if (!param.startsWith("cs_") || !paymentsEnabled()) return null;
  try {
    const session = await stripe().checkout.sessions.retrieve(param);
    if (session.client_reference_id !== userId) return null;
    const result = await fulfilCheckout(session);
    if (result === "credited" || result === "already_credited") {
      return { tone: "pass", text: `Payment received. ${session.metadata?.credits ?? "Your"} credits are in your balance.` };
    }
    if (result === "unpaid") return { tone: "muted", text: "Your payment is still processing. Credits arrive as soon as it clears." };
  } catch (err) {
    console.error("[billing] could not confirm checkout", err);
  }
  return { tone: "muted", text: "Thanks. Your credits will appear here once Stripe confirms the payment." };
}

export default async function AccountPage({ searchParams }: Props) {
  const user = await resolveAppUser();
  if (!user) redirect("/login");

  const { purchase: purchaseParam } = await searchParams;
  const notice = await purchaseNotice(Array.isArray(purchaseParam) ? purchaseParam[0] : purchaseParam, user.id);

  const [userBalance, entries] = await Promise.all([balance(user.id), history(user.id)]);

  const price = creditPricePerVariant();
  const unlimited = user.plan === "unlimited";
  const canBuy = paymentsEnabled() && !unlimited;
  const packs = canBuy ? creditPacks(price) : [];
  const row = "grid grid-cols-1 gap-x-8 gap-y-3 border-b border-line py-6 md:grid-cols-[200px_1fr]";
  const th = "kicker border-b border-rule py-2 pr-4 text-left font-medium";

  return (
    <AppPage>
      <div className="vfade">
        <PageHeader kicker="Account" title={user.name} description="Credits, display and sign-in, on one page." />

        <div className="border-t border-rule">
          <section id="credits" aria-label="Credits" className={row}>
            <p className="kicker m-0 pt-2 text-ink">Credits</p>
            <div>
              <p className="m-0 font-mono text-[56px] font-medium leading-none">
                {unlimited ? "Unlimited" : userBalance}
                {unlimited ? null : <span className="ml-3 text-[13px] font-normal text-muted">credits left</span>}
              </p>
              <p className="m-0 mt-3 max-w-[520px] text-[14px] text-ink-2">
                {price === 1 ? "One credit" : `${price} credits`} makes and checks one ad. A credit is only spent when
                the ad is made; if it fails, the credit comes back.{" "}
                {canBuy ? (
                  "Top up below whenever you need more. Credits don't expire."
                ) : (
                  <>
                    Need more during the beta? Write to{" "}
                    <a href="mailto:hello@viralyz.com" className="font-semibold text-ink underline underline-offset-4">
                      hello@viralyz.com
                    </a>
                    .
                  </>
                )}
              </p>
              {notice ? (
                <p
                  role="status"
                  className={`m-0 mt-4 max-w-[520px] text-[14px] font-semibold ${
                    notice.tone === "pass" ? "text-pass" : notice.tone === "warn" ? "text-mark" : "text-ink-2"
                  }`}
                >
                  {notice.text}
                </p>
              ) : null}
            </div>
          </section>

          {packs.length > 0 ? (
            <section aria-label="Buy credits" className={row}>
              <p className="kicker m-0 pt-2 text-ink">Buy credits</p>
              <div>
                <ul className="m-0 grid max-w-[820px] list-none grid-cols-1 gap-3 p-0 sm:grid-cols-3">
                  {packs.map((pack) => (
                    <li key={pack.id} className="flex flex-col gap-2 border border-rule bg-card p-4">
                      <p className="kicker m-0">{pack.name}</p>
                      <p className="m-0 font-mono text-[28px] font-medium leading-none">{formatPence(pack.pricePence)}</p>
                      <p className="m-0 text-[13px] text-ink-2">
                        {pack.credits} credits · {formatPence(pack.pricePence / pack.credits)} each
                      </p>
                      <form action="/api/billing/checkout" method="post" className="mt-auto pt-2">
                        <input type="hidden" name="packId" value={pack.id} />
                        <button type="submit" className={buttonClasses("primary", "md", "w-full")}>
                          Buy {pack.credits} credits
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
                <p className="m-0 mt-3 text-[13px] text-muted">
                  One-off payment through Stripe, in GBP. No subscription.
                </p>
              </div>
            </section>
          ) : null}

          <section aria-label="Credit history" className={row}>
            <p className="kicker m-0 pt-2 text-ink">History</p>
            {entries.length === 0 ? (
              <p className="m-0 text-[14px] text-ink-2">No credits in or out yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full max-w-[820px] border-collapse border-t border-rule text-[14px]">
                  <thead>
                    <tr>
                      <th className={th}>Date</th>
                      <th className={th}>What</th>
                      <th className={`${th} text-right`}>Credits</th>
                      <th className={`${th} pl-4`}>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((e) => (
                      <tr key={e.id} className="border-b border-line">
                        <td className="py-2 pr-4 font-mono text-[13px] text-ink-2">
                          {e.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                        </td>
                        <td className="py-2 pr-4 first-letter:uppercase">{e.kind.replace(/_/g, " ")}</td>
                        <td className={`py-2 pr-4 text-right font-mono text-[13px] ${e.delta > 0 ? "font-semibold text-pass" : ""}`}>
                          {formatDelta(e.delta)}
                        </td>
                        <td className="py-2 pl-4 text-ink-2">{e.note ?? ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-label="Display" className={row}>
            <p className="kicker m-0 pt-2 text-ink">Display</p>
            <div>
              <ThemeToggle />
              <p className="m-0 mt-2 text-[13px] text-muted">Light is the default. Match device follows your system setting.</p>
            </div>
          </section>

          {user.role === "admin" || user.role === "superadmin" ? (
            <section aria-label="Admin" className={row}>
              <p className="kicker m-0 pt-1 text-ink">Admin</p>
              <Link href="/admin" className="font-semibold text-ink underline underline-offset-4">
                Accounts, invites and credits
              </Link>
            </section>
          ) : null}
        </div>
      </div>
    </AppPage>
  );
}
