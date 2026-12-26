import { dayPartOf, PART_LABEL } from "./dayparts";
import { categoryHabits } from "./corrections";
import { FOR_NOW, FOR_NOW_TEXT, type ForNow } from "./for-now";
import { activityOf } from "./habits";
import { SCORING } from "./scoring-config";
import type { ActivityEvent, Category, DayPart, Snapshot } from "./types";

export { dayPartOf };
/** Something calculated from real events. Never stored: it disappears with the events behind it. */
export interface Pattern {
  key: string;
  value: string | number;
  events: number;
  /** Affinities have a small effect by themselves; the rest wait for the user to accept them. */
  active: boolean;
}

const advances = (events: ActivityEvent[]) => events.filter((event) => !event.example && (event.type === "task_done" || event.type === "micro_done"));
function top<T extends string>(values: T[]): { value: T; share: number } | null {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const [best] = [...counts].sort((a, b) => b[1] - a[1]);
  return best ? { value: best[0], share: best[1] / values.length } : null;
}

const parts = new WeakMap<ActivityEvent, DayPart | "night">();
/** Working out the hour is the slow part with years of records, and it never changes for an event. */
function partOf(event: ActivityEvent): DayPart | "night" {
  let part = parts.get(event);
  if (!part) parts.set(event, part = dayPartOf(new Date(event.createdAt)));
  return part;
}

type Affinity = { key: string; category: Category; share: number; events: number } | null;
const affinities = new WeakMap<ActivityEvent[], Map<string, Affinity>>();
/** The kind of task that usually moves forward at this time of day, if one clearly stands out. */
export function affinityAt(events: ActivityEvent[], now: Date): Affinity {
  const part = dayPartOf(now);
  const known = affinities.get(events) ?? new Map<string, Affinity>();
  affinities.set(events, known);
  if (!known.has(part)) known.set(part, affinityIn(events, part));
  return known.get(part)!;
}
function affinityIn(events: ActivityEvent[], part: DayPart | "night"): Affinity {
  const similar = advances(events).filter((event) => event.category && partOf(event) === part);
  if (similar.length < SCORING.preferenceMinEvents) return null;
  const best = top(similar.map((event) => event.category!));
  return best && best.share >= 0.5 ? { key: `affinity:${part}`, category: best.value, share: best.share, events: similar.length } : null;
}

export function observe(snapshot: Snapshot): Pattern[] {
  const events = activityOf(snapshot);
  const patterns: Pattern[] = [];
  const all = advances(events);
  if (all.length >= SCORING.preferenceMinEvents) {
    const best = top(all.map((event) => partOf(event)));
    if (best && best.share >= 0.5 && best.value !== "night") patterns.push({ key: "daypart", value: best.value, events: all.length, active: false });
  }
  for (const hour of ["T08:00:00Z", "T15:00:00Z", "T20:00:00Z"]) {
    const affinity = affinityAt(events, new Date(`2026-01-15${hour}`));
    if (affinity) patterns.push({ key: affinity.key, value: affinity.category, events: affinity.events, active: true });
  }
  const measured = new Map<Category, number[]>();
  for (const task of Object.values(snapshot.tasks)) if (!task.example && task.status === "done" && task.actualMin) measured.set(task.category, [...(measured.get(task.category) ?? []), task.actualMin]);
  for (const [category, minutes] of measured) {
    if (minutes.length < SCORING.preferenceMinEvents) continue;
    patterns.push({ key: `duration:${category}`, value: minutes.sort((a, b) => a - b)[Math.floor(minutes.length / 2)]!, events: minutes.length, active: false });
  }
  for (const { word, category, times } of categoryHabits(snapshot)) patterns.push({ key: `category:${word}`, value: category, events: times, active: false });
  return patterns.filter((pattern) => !snapshot.memories[pattern.key]);
}

export function memoryText(key: string, value: string | number | null): { text: string; use: string } {
  const [kind, detail] = key.split(":");
  if (kind === "daypart") return { text: `Te cunde más ${PART_LABEL[value as DayPart]}`, use: "A esas horas doy algo más de peso a lo que pide concentración." };
  if (kind === "duration") return { text: `Las tareas de ${detail} te llevan unos ${value} min`, use: "Uso ese tiempo al estimar tareas nuevas de esa área." };
  if (kind === "category") return { text: `Lo de «${detail}» va en ${value}`, use: "Lo pongo ahí al ordenar cosas nuevas." };
  if (kind === FOR_NOW) { const { name, use } = FOR_NOW_TEXT[value as ForNow] ?? { name: "Algo de estos días", use: "" }; return { text: name, use }; }
  // Kept by a version after this one: it is shown, so it can be forgotten, and nothing else.
  if (kind !== "affinity" || !(detail! in PART_LABEL)) return { text: "Algo que guardó otra versión de Nexto", use: "Esta no lo usa." };
  return { text: `${PART_LABEL[detail as DayPart].replace(/^p/, "P").replace(/^d/, "D")} sueles avanzar con cosas de ${value}`, use: "Da un pequeño empujón a esas tareas a esa hora." };
}
