import { dayOf, hourOf, zonesVersion } from "./dates";
import type { DayPart } from "./types";

export function dayPartOf(instant: Date): DayPart | "night" {
  const hour = hourOf(instant);
  return hour < 6 ? "night" : hour < 14 ? "morning" : hour < 20 ? "afternoon" : "evening";
}
export const PART_LABEL = { morning: "por la mañana", afternoon: "por la tarde", evening: "por la noche", night: "de madrugada" };

const days = new Map<string, string>(), parts = new Map<string, DayPart | "night">();
let version = zonesVersion;
function fresh() { if (version !== zonesVersion) { version = zonesVersion; days.clear(); parts.clear(); } }
/** Turning instants into local days is the slow part, and it never changes. */
export function localDay(at: string): string {
  fresh();
  let day = days.get(at);
  if (!day) { if (days.size > 100_000) days.clear(); days.set(at, day = dayOf(new Date(at))); }
  return day;
}
export function localPart(at: string): DayPart | "night" {
  fresh();
  let part = parts.get(at);
  if (!part) { if (parts.size > 100_000) parts.clear(); parts.set(at, part = dayPartOf(new Date(at))); }
  return part;
}
