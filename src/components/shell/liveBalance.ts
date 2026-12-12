"use client";

import { useEffect, useState } from "react";

const EVENT = "viralyz:balance";

/** Tells the shell the credit balance changed, without re-rendering the page on the server. */
export function announceBalance(balance: unknown) {
  if (typeof balance !== "number" || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<number>(EVENT, { detail: balance }));
}

/** The server-rendered balance, kept current by announceBalance. A new server value wins. */
export function useLiveBalance(initial: number | undefined): number | undefined {
  const [live, setLive] = useState<{ from: number | undefined; value: number | undefined }>({
    from: initial,
    value: initial,
  });
  if (live.from !== initial) setLive({ from: initial, value: initial });

  useEffect(() => {
    const onBalance = (e: Event) => setLive((prev) => ({ ...prev, value: (e as CustomEvent<number>).detail }));
    window.addEventListener(EVENT, onBalance);
    return () => window.removeEventListener(EVENT, onBalance);
  }, []);

  return live.value;
}
