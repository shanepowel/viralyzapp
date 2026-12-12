"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { announceBalance } from "@/components/shell/liveBalance";
import { isOpen, toCreativeDTO, type CreativeDTO } from "@/components/studio/proof";

const POLL_INTERVAL_MS = 2000;
/** Consecutive failed polls before we stop and tell the person. Transient blips retry quietly. */
const MAX_POLL_FAILURES = 5;

const POLL_LOST_MESSAGE =
  "Lost touch with the server while an ad was being made. Reload the page to see where it got to.";

/**
 * Polls in-flight creatives until they settle.
 *
 * Network errors and 5xx responses are retried with backoff instead of stopping silently.
 * A settled ad's response carries the credit balance (it may include a refund), which is
 * passed to the shell. Timers are cleared on unmount.
 */
export function useCreativePolling(onUpdate: (creative: CreativeDTO) => void) {
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const unmounted = useRef(false);
  const onUpdateRef = useRef(onUpdate);
  const [pollError, setPollError] = useState<string | null>(null);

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

  const poll = useCallback((id: string) => {
    clearTimeout(timers.current[id]);
    let failures = 0;

    function schedule(delay: number) {
      if (unmounted.current) return;
      timers.current[id] = setTimeout(() => void tick(), delay);
    }

    async function tick() {
      let data: { creative?: Parameters<typeof toCreativeDTO>[0]; balance?: number } | null = null;
      let gone = false;
      try {
        const res = await fetch(`/api/studio/creatives/${id}`);
        if (res.ok) data = await res.json();
        else gone = res.status === 404 || res.status === 401;
      } catch {
        // Network error: fall through to the retry below.
      }
      if (unmounted.current) return;

      if (data?.creative) {
        failures = 0;
        setPollError(null);
        onUpdateRef.current(toCreativeDTO(data.creative));
        if (isOpen(data.creative.status)) {
          schedule(POLL_INTERVAL_MS);
        } else {
          delete timers.current[id];
          announceBalance(data.balance);
        }
        return;
      }

      failures += 1;
      if (gone || failures >= MAX_POLL_FAILURES) {
        delete timers.current[id];
        setPollError(POLL_LOST_MESSAGE);
        return;
      }
      schedule(POLL_INTERVAL_MS * 2 ** failures);
    }

    void tick();
  }, []);

  return { poll, pollError };
}
