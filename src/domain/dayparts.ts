import { hourOf } from "./dates";
import type { DayPart } from "./types";

export function dayPartOf(instant: Date): DayPart | "night" {
  const hour = hourOf(instant);
  return hour < 6 ? "night" : hour < 14 ? "morning" : hour < 20 ? "afternoon" : "evening";
}
export const PART_LABEL = { morning: "por la mañana", afternoon: "por la tarde", evening: "por la noche", night: "de madrugada" };
