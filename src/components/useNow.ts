"use client";
import { useEffect, useState } from "react";
/** Current time, refreshed every minute so postponed tasks come back by themselves. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(timer); }, []);
  return now;
}
