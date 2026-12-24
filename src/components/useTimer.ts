"use client";
import { useEffect, useState } from "react";

/** Counts real elapsed time, so it stays right when the tab sleeps. */
export function useTimer() {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [before, setBefore] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => { if (startedAt === null) return; const timer = setInterval(() => tick((value) => value + 1), 500); return () => clearInterval(timer); }, [startedAt]);
  const elapsed = () => before + (startedAt === null ? 0 : Date.now() - startedAt);
  return {
    seconds: Math.floor(elapsed() / 1000), running: startedAt !== null, used: startedAt !== null || before > 0,
    toggle() { if (startedAt === null) setStartedAt(Date.now()); else { setBefore(elapsed()); setStartedAt(null); } },
    /** Minutes measured, or null when the timer was never used. */
    take() { const total = elapsed(); setBefore(0); setStartedAt(null); return total > 0 ? Math.max(1, Math.round(total / 60_000)) : null; },
  };
}
