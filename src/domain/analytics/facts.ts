import { dayOf, zonesVersion } from "../dates";
import { dayPartOf } from "../dayparts";
import { isTreatment } from "../habits";
import type { ActivityEvent, Category, DayPart, Energy, Habit, HabitLog, Snapshot, Task } from "../types";

/* The only place where analysis reads records. Everything else calculates from these facts, so no two figures can disagree. */

export type Kind = "step" | "task" | "habit";
/** Something that really happened, once, on a day. */
export interface Fact {
  id: string;
  kind: Kind;
  day: string;
  /** The instant, or null when it was recorded on another day and nobody knows the hour. */
  at: string | null;
  part: DayPart | "night" | null;
  /** Done only in part. */
  half: boolean;
  category: Category | null;
  projectId: string | null;
  taskId: string | null;
  habitId: string | null;
  /** Null once what it belonged to has been deleted. */
  title: string | null;
  /** The task a step belongs to. */
  of: string | null;
  /** Only when it was declared that day, at that time or before. */
  energy: Energy | null;
  /** Measured with the timer. */
  minutes: number | null;
  /** Planned minutes of a step. */
  size: number | null;
  treatment: boolean;
}
export interface Declared { at: string; day: string; energy: Energy }
export interface Facts {
  list: Fact[];
  /** Day of the first record. Before it there is no data, which is not the same as nothing done. */
  first: string | null;
  declared: Declared[];
  /** "Ahora no", or choosing another day to see it. */
  postponed: { taskId: string; day: string }[];
  /** Minutes measured with the timer, on the day they were spent. */
  timed: { day: string; minutes: number; category: Category | null; title: string | null }[];
  /** By task, when it was archived for the last time. */
  archivedOn: Map<string, string>;
  finished: Map<string, ActivityEvent>;
}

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

type Source = Pick<Snapshot, "tasks" | "events" | "habitLogs" | "habits" | "rewards">;
let known: { source: Source; facts: Facts } | null = null;
/** Kept in memory while its records are the same ones, so it renews itself when anything changes. */
export function factsOf(source: Source): Facts {
  if (known && known.source.tasks === source.tasks && known.source.events === source.events && known.source.habitLogs === source.habitLogs && known.source.habits === source.habits && known.source.rewards === source.rewards) return known.facts;
  known = { source, facts: read(source) };
  return known.facts;
}

function read({ tasks, events, habitLogs, habits, rewards }: Source): Facts {
  const list: Fact[] = [], declared: Declared[] = [], postponed: Facts["postponed"] = [], timed: Facts["timed"] = [];
  const archivedOn = new Map<string, string>(), finished = new Map<string, ActivityEvent>(), byStep = new Map<string, ActivityEvent>(), byMoment = new Map<string, ActivityEvent>(), lastPartial = new Map<string, string>();
  let first: string | null = null;
  const see = (day: string) => { if (!first || day < first) first = day; };
  const orphans: ActivityEvent[] = [];
  for (const event of Object.values(events)) {
    if (event.example) continue;
    const day = localDay(event.createdAt);
    see(day);
    if (event.type === "energy") declared.push({ at: event.createdAt, day, energy: event.energy });
    if (event.minutes && (event.type === "micro_done" || event.type === "partial" || event.type === "task_done")) timed.push({ day, minutes: event.minutes, category: event.category, title: event.taskId ? tasks[event.taskId]?.title ?? null : null });
    if (!event.taskId) { if (event.type === "micro_done" || event.type === "task_done") orphans.push(event); continue; }
    if (event.type === "postponed") postponed.push({ taskId: event.taskId, day });
    if (event.type === "archived" && day > (archivedOn.get(event.taskId) ?? "")) archivedOn.set(event.taskId, day);
    if (event.type === "task_done" && event.createdAt > (finished.get(event.taskId)?.createdAt ?? "")) finished.set(event.taskId, event);
    if (event.type === "micro_done") { if (event.stepId) byStep.set(event.stepId, event); byMoment.set(`${event.taskId}|${event.createdAt}`, event); }
    if (event.type === "partial") for (const key of event.stepId ? [event.stepId, event.taskId] : [event.taskId]) if (event.createdAt > (lastPartial.get(key) ?? "")) lastPartial.set(key, event.createdAt);
  }
  declared.sort((a, b) => a.at.localeCompare(b.at));
  const energies = new Map<string, Declared[]>();
  for (const item of declared) energies.set(item.day, [...(energies.get(item.day) ?? []), item]);
  const energyAt = (day: string, at: string | null) => (at ? energies.get(day)?.findLast((item) => item.at <= at)?.energy ?? null : null);
  const add = (fact: Omit<Fact, "day" | "part" | "energy" | "treatment" | "at"> & { day?: string; at: string | null; treatment?: boolean }) => {
    const day = fact.day ?? localDay(fact.at!);
    list.push({ treatment: false, ...fact, day, part: fact.at ? localPart(fact.at) : null, energy: energyAt(day, fact.at) });
  };

  const seen = new Set<string>();
  for (const task of Object.values(tasks)) {
    if (task.example) continue;
    see(localDay(task.createdAt));
    const shared = { category: task.category, taskId: task.id, habitId: null };
    for (const step of task.microactions) {
      // Joining two tasks leaves the same step in both. Marks of zero minutes are old notes, not steps.
      if (step.minutes <= 0 || seen.has(step.id)) continue;
      const at = step.doneAt ?? (step.half ? lastPartial.get(step.id) ?? lastPartial.get(task.id) ?? null : null);
      if (!at) continue;
      // Finishing a step also ticks its smaller pieces: nobody did them one by one.
      if (step.doneAt && step.pieceOf && task.microactions.some((other) => other.id === step.pieceOf && other.doneAt === step.doneAt)) continue;
      seen.add(step.id);
      const event = byStep.get(step.id) ?? byMoment.get(`${task.id}|${at}`);
      add({ ...shared, id: `step:${step.id}`, kind: "step", at, half: !step.doneAt, projectId: event?.projectId !== undefined ? event.projectId : task.projectId, title: step.title, of: task.title, minutes: event?.minutes ?? null, size: step.minutes });
    }
    if (task.completedAt && (task.status === "done" || task.status === "archived")) {
      const event = finished.get(task.id);
      add({ ...shared, id: `task:${task.id}`, kind: "task", at: task.completedAt, half: false, projectId: event?.projectId !== undefined ? event.projectId : task.projectId, title: task.title, of: null, minutes: task.actualMin || null, size: null });
    }
  }
  for (const event of orphans) add({ id: `gone:${event.id}`, kind: event.type === "task_done" ? "task" : "step", at: event.createdAt, half: false, category: event.category, projectId: event.projectId ?? null, taskId: null, habitId: null, title: null, of: null, minutes: event.minutes, size: null });

  for (const log of Object.values(habitLogs)) {
    if (log.example || log.state === "skipped") continue;
    see(log.day);
    const habit = habits[log.habitId], at = log.imported ? null : log.entries.findLast((entry) => localDay(entry.at) === log.day)?.at ?? null;
    add({ id: `habit:${log.id}`, kind: "habit", day: log.day, at, half: log.state === "partial", category: habit?.category ?? null, projectId: null, taskId: null, habitId: log.habitId, title: habit?.name ?? null, of: null, minutes: null, size: null, treatment: !!habit && isTreatment(habit.name) });
  }
  // A deleted habit takes its records with it. What is left of what was done is that it was recognized.
  for (const reward of Object.values(rewards)) if (reward.reason === "habit" && !reward.sourceId && !reward.example) {
    see(reward.day);
    add({ id: `gone:${reward.id}`, kind: "habit", day: reward.day, at: null, half: reward.points < 10, category: reward.category ?? null, projectId: null, taskId: null, habitId: null, title: null, of: null, minutes: null, size: null });
  }
  list.sort((a, b) => a.day.localeCompare(b.day) || (a.at ?? "").localeCompare(b.at ?? "") || a.id.localeCompare(b.id));
  return { list, first, declared, postponed, timed, archivedOn, finished };
}

export interface Span { from: string; to: string }
export const within = (day: string, { from, to }: Span) => day >= from && day <= to;
/** Facts are in order of day, so a stretch is found without looking at all of them. */
export function factsIn(facts: Facts, span: Span): Fact[] {
  const at = (day: string) => { let low = 0, high = facts.list.length; while (low < high) { const middle = (low + high) >> 1; if (facts.list[middle]!.day < day) low = middle + 1; else high = middle; } return low; };
  return facts.list.slice(at(span.from), at(`${span.to}~`));
}
export const real = <T extends Task | Habit | HabitLog>(records: Record<string, T>) => Object.values(records).filter((record) => !record.example);
