"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { useNow } from "@/components/useNow";
import { worldOf, type World } from "@/domain/analytics/metrics";
import { DEFAULT_PERIOD, grainOf, grainsFor, isPeriod, periodOf, type Grain, type PeriodKey } from "@/domain/analytics/periods";
import { dayOf } from "@/domain/dates";
import { preferencesOf, useApp } from "@/state/app-store";

/** The period lives in the address, so reloading and going back keep it. */
export function usePeriod(): { world: World; grain: Grain; grains: Grain[]; href: (patch: Record<string, string | null>, path?: string) => string; go: (patch: Record<string, string | null>, path?: string) => void } {
  const params = useSearchParams(), router = useRouter(), today = dayOf(useNow()), snapshot = useApp((state) => state.snapshot), setAnalysis = useApp((state) => state.setAnalysis);
  const asked = params.get("periodo"), stored = preferencesOf(snapshot).period;
  const key: PeriodKey = isPeriod(asked) ? asked : isPeriod(stored) && stored !== "fechas" ? stored : DEFAULT_PERIOD, from = params.get("desde"), to = params.get("hasta"), by = params.get("por");
  const { tasks, projects, events, habits, habitLogs, routines, routineLogs, rewards } = snapshot, points = preferencesOf(snapshot).points;
  const period = useMemo(() => periodOf(key, today, { from, to }), [key, today, from, to]);
  // Only what is counted: a message or a setting does not make it work everything out again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const world = useMemo(() => worldOf(snapshot, period, today), [tasks, projects, events, habits, habitLogs, routines, routineLogs, rewards, points, period, today]);
  const grains = grainsFor(period), grain = grains.find((item) => item === by) ?? (grains.includes(grainOf(period)) ? grainOf(period) : grains[0] ?? "dia");
  const href = (patch: Record<string, string | null>, path = "/analisis") => { const next = new URLSearchParams(params); next.set("periodo", key); for (const [name, value] of Object.entries(patch)) if (value === null) next.delete(name); else next.set(name, value); return `${path}?${next}`; };
  return { world, grain, grains, href, go: (patch, path) => {
    // Without a period in the address, "back" would open the one just chosen.
    if (!asked) window.history.replaceState(null, "", href({}, path));
    if (patch.periodo && patch.periodo !== "fechas") setAnalysis({ period: patch.periodo }); router.push(href(patch, path), { scroll: false }); } };
}
