import { addDays, addMonths, dayOf, daysBetween, mondayOf, timeOf, toMinutes, toTime, weekday, weekStart } from "./dates";
import { hoursOn, isWorkDay, preferencesOf } from "./preferences";
import { isOpen } from "./progress";
import type { Habit, Repeat, ScheduledBlock, Snapshot, Task } from "./types";

// --- Repetition ------------------------------------------------------------

/** First occurrence strictly after `from`. */
export function nextOccurrence(repeat: Repeat, from: string): string {
  if (repeat.kind === "every") return addDays(from, Math.max(1, repeat.every));
  if (repeat.kind === "monthly") {
    const here = addMonths(from, 0, repeat.monthDay);
    return here > from ? here : addMonths(from, repeat.each ?? 1, repeat.monthDay);
  }
  const each = repeat.each ?? 1, monday = mondayOf(from);
  for (let ahead = 1; ahead <= 7; ahead++) { const day = addDays(from, ahead); if (repeat.days.includes(weekday(day))) return mondayOf(day) === monday ? day : addDays(day, 7 * (each - 1)); }
  return addDays(from, 7 * each);
}
/** The first day of a series that starts on `from` or later. */
export const firstOccurrence = (repeat: Repeat, from: string): string => (repeat.kind === "every" ? from : nextOccurrence({ ...repeat, each: 1 }, addDays(from, -1)));
/** "Every two weeks" counts from its own days, so it is followed step by step from the last one. */
function onwards(repeat: Repeat, day: string, enough: (day: string) => boolean): string {
  let next = day;
  for (let count = 0; count < 600 && !enough(next); count++) next = nextOccurrence(repeat, next);
  return next;
}
/** Where a missed occurrence stands today. Nothing accumulates: there is always just one. */
export function currentDay(repeat: Repeat | null, day: string, today: string): string {
  if (!repeat || day >= today) return day;
  if (repeat.kind === "every") return today;
  return (repeat.each ?? 1) > 1 ? onwards(repeat, day, (next) => next >= today) : nextOccurrence(repeat, addDays(today, -1));
}
/** The day of the occurrence that follows one finished on `doneOn`. */
export function followingDay(repeat: Repeat, planned: string | null, doneOn: string): string {
  if (planned && repeat.kind !== "every" && (repeat.each ?? 1) > 1) return onwards(repeat, nextOccurrence(repeat, planned), (next) => next > doneOn);
  return repeat.kind === "every" || !planned || planned < doneOn ? nextOccurrence(repeat, doneOn) : nextOccurrence(repeat, planned);
}
const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export function repeatText(repeat: Repeat): string {
  if (repeat.kind === "every") return repeat.every === 1 ? "Cada día" : `Cada ${repeat.every} días desde que la terminas`;
  const each = repeat.each ?? 1;
  if (repeat.kind === "monthly") return each > 1 ? `El día ${repeat.monthDay}, cada ${each} meses` : `El día ${repeat.monthDay} de cada mes`;
  const days = [...repeat.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((day) => WEEKDAYS[day]!);
  if (each > 1) return `Cada ${each} semanas, ${days.length === 7 ? "todos los días" : `el ${new Intl.ListFormat("es-ES").format(days)}`}`;
  return days.length === 7 ? "Cada día" : `Cada ${new Intl.ListFormat("es-ES").format(days)}`;
}

// --- What is on each day -----------------------------------------------------

export interface Entry {
  key: string;
  kind: "appointment" | "plan" | "deadline" | "forecast";
  title: string;
  /** Exactly one of the two. */
  task: Task | null;
  habit: Habit | null;
  /** Still to be done. */
  open: boolean;
  block: ScheduledBlock | null;
  day: string;
  start: string | null;
  minutes: number;
}
export const blocksOf = (snapshot: Pick<Snapshot, "blocks">, taskId: string) => Object.values(snapshot.blocks).filter((block) => block.taskId === taskId).sort(byWhen);
const byWhen = (a: { day: string; start: string | null }, b: { day: string; start: string | null }) => a.day.localeCompare(b.day) || (a.start ?? "").localeCompare(b.start ?? "");

/** The next time a task is planned, or null. */
export function upcomingBlock(snapshot: Pick<Snapshot, "blocks">, task: Task, today: string): ScheduledBlock | null {
  const block = blocksOf(snapshot, task.id).find((item) => currentDay(task.repeat, item.day, today) >= today);
  return block ? { ...block, day: currentDay(task.repeat, block.day, today) } : null;
}

/** Everything between two days, both included. Forecasts are worked out here and never stored. */
export function entriesBetween(snapshot: Pick<Snapshot, "tasks" | "blocks"> & Partial<Pick<Snapshot, "habits" | "habitLogs">>, from: string, to: string, today: string): Entry[] {
  const entries: Entry[] = [];
  const inside = (day: string) => day >= from && day <= to;
  for (const block of Object.values(snapshot.blocks)) {
    if (block.habitId) {
      const habit = snapshot.habits?.[block.habitId];
      if (habit && habit.status === "active" && inside(block.day)) entries.push({ key: block.id, kind: "plan", title: habit.name, task: null, habit, open: !snapshot.habitLogs?.[`${habit.id}@${block.day}`], block, day: block.day, start: block.start, minutes: block.minutes });
      continue;
    }
    const task = block.taskId ? snapshot.tasks[block.taskId] : undefined;
    if (!task || task.status === "archived") continue;
    const open = isOpen(task);
    const day = open ? currentDay(task.repeat, block.day, today) : block.day;
    const base = { title: task.title, task, habit: null, open, block, start: block.start, minutes: block.minutes };
    if (inside(day)) entries.push({ ...base, key: block.id, kind: task.appointment ? "appointment" : "plan", day });
    if (!open || !task.repeat) continue;
    const slot = block.usual ?? block;
    const anchor = block.usual && block.usual.day > day ? block.usual.day : day;
    for (let next = nextOccurrence(task.repeat, anchor), count = 0; next <= to && count < 400; next = nextOccurrence(task.repeat, next), count++) {
      if (inside(next)) entries.push({ ...base, key: `${block.id}@${next}`, kind: "forecast", day: next, start: slot.start, minutes: slot.minutes });
    }
  }
  for (const task of Object.values(snapshot.tasks)) {
    if (task.deadline && task.deadlineConfirmed && isOpen(task) && inside(task.deadline)) entries.push({ key: `${task.id}!`, kind: "deadline", title: task.title, task, habit: null, open: true, block: null, day: task.deadline, start: null, minutes: 0 });
  }
  return entries.sort((a, b) => byWhen(a, b) || (a.task ?? a.habit!).createdAt.localeCompare((b.task ?? b.habit!).createdAt) || a.key.localeCompare(b.key));
}

/** Days with some real progress, for the month view. */
export function progressDays(snapshot: Pick<Snapshot, "events" | "habitLogs">): Set<string> {
  const days = new Set(Object.values(snapshot.events).filter((event) => event.type === "micro_done" || event.type === "partial" || event.type === "task_done").map((event) => dayOf(new Date(event.createdAt))));
  for (const log of Object.values(snapshot.habitLogs)) if (log.state !== "skipped") days.add(log.day);
  return days;
}
/** From Monday, for counts. */
export const weekDays = (day: string) => Array.from({ length: 7 }, (_, index) => addDays(mondayOf(day), index));
/** As the user wants to see it. */
export const drawnWeek = (day: string) => Array.from({ length: 7 }, (_, index) => addDays(weekStart(day), index));
/** Whole weeks that cover the month, to draw it. */
export function monthDays(day: string): string[] {
  const first = `${day.slice(0, 7)}-01`;
  const start = weekStart(first), end = addDays(weekStart(addDays(addMonths(first, 1), -1)), 6);
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, index) => addDays(start, index));
}

// --- Time ----------------------------------------------------------------------

export interface Gap { start: string; minutes: number }
const timed = (entries: Entry[]) => entries.filter((entry) => entry.start !== null && entry.kind !== "deadline" && entry.open).map((entry) => { const start = toMinutes(entry.start!); return { start, end: start + entry.minutes }; }).sort((a, b) => a.start - b.start);
/** Free stretches of 15 minutes or more between two hours. */
/** `buffer`: minutes left free around what is already there. */
export function freeGaps(entries: Entry[], from: string, to: string, buffer = 0): Gap[] {
  const gaps: Gap[] = [];
  let at = toMinutes(from);
  const end = toMinutes(to);
  for (const busy of [...timed(entries).map((entry) => ({ start: entry.start - buffer, end: entry.end + buffer })), { start: end, end }]) {
    const until = Math.min(busy.start, end);
    if (until - at >= 15) gaps.push({ start: toTime(at), minutes: until - at });
    at = Math.max(at, busy.end);
  }
  return gaps;
}
export type Load = "free" | "light" | "balanced" | "full" | "over";
export const LOAD_TEXT: Record<Load, string> = { free: "libre", light: "ligero", balanced: "equilibrado", full: "lleno", over: "lleno" };
export const plannedMinutes = (entries: Entry[]) => entries.filter((entry) => entry.kind !== "deadline" && entry.open).reduce((sum, entry) => sum + entry.minutes, 0);
/** `most`: minutes the user wants in a day, or null for what its hours allow. */
export function loadOf(entries: Entry[], from: string, to: string, most: number | null = null): Load {
  const minutes = plannedMinutes(entries), share = minutes / (most ?? Math.max(60, toMinutes(to) - toMinutes(from)));
  return minutes === 0 ? "free" : share < 0.35 ? "light" : share < 0.75 ? "balanced" : share <= 1 ? "full" : "over";
}
/** Timed entries in order, with the ones that overlap together so they can go side by side. */
export function overlapping(entries: Entry[]): Entry[][] {
  const groups: Entry[][] = [];
  let end = -1;
  for (const entry of entries.filter((item) => item.start !== null && item.kind !== "deadline")) {
    const start = toMinutes(entry.start!);
    if (start < end) groups.at(-1)!.push(entry); else groups.push([entry]);
    end = Math.max(end, start + entry.minutes);
  }
  return groups;
}

/** What Next Move needs to know about the plan of each task today. */
export type Plan = "now" | "today" | "later" | null;
export function planOf(task: Task, blocks: ScheduledBlock[], now: Date): Plan {
  if (!blocks.length) return null;
  const today = dayOf(now), minute = toMinutes(timeOf(now));
  let later = false, past = false, todays = false;
  for (const block of blocks) {
    const day = currentDay(task.repeat, block.day, today);
    if (day > today) later = true;
    else if (day < today) past = true;
    else { todays = true; if (block.start && minute >= toMinutes(block.start) - 15 && minute < toMinutes(block.start) + block.minutes) return "now"; }
  }
  return todays ? "today" : later && !past ? "later" : null;
}
/** The next appointment today, if any. */
export function nextAppointment(snapshot: Pick<Snapshot, "tasks" | "blocks">, now: Date): { title: string; start: string; inMinutes: number } | null {
  const today = dayOf(now), minute = toMinutes(timeOf(now));
  const next = entriesBetween(snapshot, today, today, today).find((entry) => entry.kind === "appointment" && entry.open && entry.start && toMinutes(entry.start) >= minute);
  return next ? { title: next.title, start: next.start!, inMinutes: toMinutes(next.start!) - minute } : null;
}
/** A single appointment whose moment has gone by. It is not pending work. */
export function isPastAppointment(task: Task, blocks: ScheduledBlock[], today: string): boolean {
  return task.appointment && !task.repeat && blocks.length > 0 && blocks.every((block) => block.day < today);
}

/** Days, or free hours, that could suit something of that length. Only proposals: anything can be put anywhere. */
export function proposeTimes(snapshot: Snapshot, { minutes, work, now }: { minutes: number; work: boolean; now: Date }, count = 3): { day: string; start: string | null }[] {
  const preferences = preferencesOf(snapshot), today = dayOf(now), last = addDays(today, 13);
  const byDay = new Map<string, Entry[]>();
  for (const entry of entriesBetween(snapshot, today, last, today)) byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry]);
  const found: { day: string; start: string | null }[] = [];
  for (let day = today; day <= last && found.length < count; day = addDays(day, 1)) {
    if (work && !isWorkDay(preferences, day)) continue;
    const entries = byDay.get(day) ?? [], { start, end } = hoursOn(preferences, day);
    const from = day === today ? later(start, toTime(Math.min(1439, Math.ceil((toMinutes(timeOf(now)) + 1) / 15) * 15))) : start;
    const room = preferences.dayLoad ?? toMinutes(end) - toMinutes(start);
    if (plannedMinutes(entries) + minutes > room || toMinutes(end) - toMinutes(from) < minutes) continue;
    const hours = work && preferences.workStart && preferences.workEnd ? { from: later(from, preferences.workStart), to: preferences.workEnd < end ? preferences.workEnd : end } : { from, to: end };
    const gap = hours.from < hours.to ? freeGaps(entries, hours.from, hours.to, preferences.buffer).find((item) => item.minutes >= minutes) : undefined;
    if (preferences.planWith === "days") found.push({ day, start: null });
    else if (gap) found.push({ day, start: gap.start });
  }
  return found;
}
const later = (a: string, b: string) => (a > b ? a : b);
