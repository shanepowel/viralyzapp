"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { announceBalance } from "@/components/shell/liveBalance";
import { isOpen, toCreativeDTO, type CreativeDTO } from "@/components/studio/proof";

const POLL_INTERVAL_MS = 2000;
/** Consecutive failed polls before we stop and tell the person. Transient blips retry quietly. */
const MAX_POLL_FAILURES = 5;

type Lost = "network" | "gone" | "signed_out";

const LOST_MESSAGES: Record<Lost, string> = {
  network: "Lost touch with the server while an ad was being made. Reload the page to see where it got to.",
  gone: "An ad that was being made no longer exists.",
  signed_out: "Your session has ended. Sign in again to see your ads.",
};

type PollResponse = {
  creative?: Parameters<typeof toCreativeDTO>[0];
  balance?: number;
  balanceAt?: number;
};

/**
 * Polls in-flight creatives until they settle.
 *
 * Network errors and 5xx responses are retried with backoff instead of stopping silently;
 * an ad that can't be followed is reported until it is polled successfully again.
 * A settled ad's response carries the credit balance (it may include a refund), which is
 * passed to the shell. Timers are cleared on unmount, and `stop` drops ads that are no
 * longer on screen.
 */
export function useCreativePolling(onUpdate: (creative: CreativeDTO) => void) {
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  /** Latest run per id; a tick from an older run exits instead of forking a second loop. */
  const runs = useRef<Record<string, number>>({});
  const unmounted = useRef(false);
  const onUpdateRef = useRef(onUpdate);
  const [lost, setLost] = useState<Record<string, Lost>>({});

  useEffect(() => {
    onUpdateRef.current = onUpdate;
  });

  useEffect(() => {
    unmounted.current = false;
    const live = timers.current;
    return () => {
      unmounted.current = true;
      for (const timer of Object.values(live)) clearTimeout(timer);
    };
  }, []);

  const markLost = useCallback((id: string, why: Lost | null) => {
    setLost((prev) => {
      if (why === null) {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return prev[id] === why ? prev : { ...prev, [id]: why };
    });
  }, []);

  const stop = useCallback(
    (ids: Iterable<string>) => {
      for (const id of ids) {
        clearTimeout(timers.current[id]);
        delete timers.current[id];
        runs.current[id] = (runs.current[id] ?? 0) + 1;
        markLost(id, null);
      }
    },
    [markLost],
  );

  const poll = useCallback(
    (id: string) => {
      clearTimeout(timers.current[id]);
      const run = (runs.current[id] ?? 0) + 1;
      runs.current[id] = run;
      let failures = 0;
      const current = () => !unmounted.current && runs.current[id] === run;

      function schedule(delay: number) {
        if (!current()) return;
        timers.current[id] = setTimeout(() => void tick(), delay);
      }

      async function tick() {
        let data: PollResponse | null = null;
        let lostAs: Lost | null = null;
        try {
          const res = await fetch(`/api/studio/creatives/${id}`);
          if (res.ok) data = await res.json();
          else if (res.status === 404) lostAs = "gone";
          else if (res.status === 401) lostAs = "signed_out";
        } catch {
          // Network error: fall through to the retry below.
        }
        if (!current()) return;

        if (data?.creative) {
          failures = 0;
          markLost(id, null);
          onUpdateRef.current(toCreativeDTO(data.creative));
          if (isOpen(data.creative.status)) {
            schedule(POLL_INTERVAL_MS);
          } else {
            delete timers.current[id];
            announceBalance(data.balance, data.balanceAt);
          }
          return;
        }

        failures += 1;
        if (lostAs || failures >= MAX_POLL_FAILURES) {
          delete timers.current[id];
          markLost(id, lostAs ?? "network");
          return;
        }
        schedule(POLL_INTERVAL_MS * 2 ** failures);
      }

      void tick();
    },
    [markLost],
  );

  const reasons = Object.values(lost);
  const worst = (["signed_out", "gone", "network"] as const).find((why) => reasons.includes(why));
  const pollError = worst ? LOST_MESSAGES[worst] : null;

  return { poll, stop, pollError };
}
