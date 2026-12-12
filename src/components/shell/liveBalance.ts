"use client";

import { useEffect, useState } from "react";

const EVENT = "viralyz:balance";

type BalanceDetail = { balance: number; at: number };

/**
 * Tells the shell the credit balance changed, without re-rendering the page on the server.
 * `at` is when the server read it; an older reading never replaces a newer one.
 */
export function announceBalance(balance: unknown, at: unknown) {
  if (typeof balance !== "number" || typeof window === "undefined") return;
  const detail: BalanceDetail = { balance, at: typeof at === "number" ? at : Date.now() };
  window.dispatchEvent(new CustomEvent<BalanceDetail>(EVENT, { detail }));
}

type Live = { from: number | undefined; value: number | undefined; at: number };

/** The server-rendered balance, kept current by announceBalance. A new server value wins. */
export function useLiveBalance(initial: number | undefined): number | undefined {
  const [live, setLive] = useState<Live>({ from: initial, value: initial, at: 0 });
  if (live.from !== initial) setLive({ from: initial, value: initial, at: 0 });

  useEffect(() => {
    const onBalance = (e: Event) => {
      const { balance, at } = (e as CustomEvent<BalanceDetail>).detail;
      setLive((prev) => (at < prev.at ? prev : { ...prev, value: balance, at }));
    };
    window.addEventListener(EVENT, onBalance);
    return () => window.removeEventListener(EVENT, onBalance);
  }, []);

  return live.value;
}
