import { hourOf, weekday } from "../dates";
import type { DayPart, Energy } from "../types";
import { within, type Fact, type Kind, type Span } from "./facts";
import type { World } from "./metrics";
import { daysOf } from "./periods";
import { median, PART_HOURS, PART_NAMES, WEEKDAYS } from "./words";

export const MIN_TIMED = 10;
export function byPart(list: Fact[]): { key: DayPart | "night"; name: string; hours: string; value: number }[] {
  return (["morning", "afternoon", "evening", "night"] as const).map((key) => ({ key, name: PART_NAMES[key], hours: PART_HOURS[key], value: list.filter((fact) => fact.part === key).length }));
}
export function byHour(list: Fact[]): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const { at } of list) if (at) hours[hourOf(new Date(at))]!++;
  return hours;
}
/** Days of the period with data behind them: from the first record on. */
export const covered = ({ facts, period }: Pick<World, "facts" | "period">): Span => ({ from: facts.first && facts.first > period.from ? facts.first : period.from, to: period.to });
/** Average per Monday, per Tuesday… because a period may have more of one than of another. */
export function byWeekday(world: World): { name: string; total: number; days: number; mean: number }[] {
  const days = [0, 0, 0, 0, 0, 0, 0], totals = [0, 0, 0, 0, 0, 0, 0], at = (day: string) => (weekday(day) + 6) % 7;
  if (world.facts.first) for (const day of daysOf(covered(world))) days[at(day)]!++;
  for (const fact of world.list) totals[at(fact.day)]!++;
  return WEEKDAYS.map((name, index) => ({ name, total: totals[index]!, days: days[index]!, mean: days[index] ? totals[index]! / days[index]! : 0 }));
}

export const MIN_DECLARED = 3;
export interface EnergyView { key: Energy; days: number; step: number; task: number; habit: number; /** Usual minutes of the steps. */ size: number | null }
/** Averages per day with that energy. Without them, the most common one would always look like the best. */
export function byEnergy({ facts, list, period }: World): EnergyView[] {
  return (["low", "medium", "high"] as const).map((key) => {
    const days = new Set(facts.declared.filter((item) => item.energy === key && within(item.day, period)).map((item) => item.day)).size, own = list.filter((fact) => fact.energy === key);
    const mean = (kind: Kind) => (days ? own.filter((fact) => fact.kind === kind).length / days : 0);
    return { key, days, step: mean("step"), task: mean("task"), habit: mean("habit"), size: median(own.flatMap((fact) => (fact.kind === "step" && fact.size ? [fact.size] : []))) };
  });
}

export interface Month { key: string; days: { day: string; count: number; /** Before the first record. */ unknown: boolean }[] }
export const LEVELS_TEXT = ["Nada", "1", "2 o 3", "4 a 6", "7 o más"];
export const intensity = (count: number) => (count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 6 ? 3 : 4);
export function calendar({ list, facts, period }: World, kind: Kind | "all"): Month[] {
  const counts = new Map<string, number>();
  for (const fact of list) if (kind === "all" || fact.kind === kind) counts.set(fact.day, (counts.get(fact.day) ?? 0) + 1);
  const months: Month[] = [];
  for (const day of daysOf(period)) {
    const key = day.slice(0, 7);
    if (months.at(-1)?.key !== key) months.push({ key, days: [] });
    months.at(-1)!.days.push({ day, count: counts.get(day) ?? 0, unknown: !facts.first || day < facts.first });
  }
  return months;
}
