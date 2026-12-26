import { currentDay, nextOccurrence } from "./calendar";
import { addDays, addMonths, dayOf, daysBetween, hourOf, mondayOf, timeOf, toMinutes, weekday } from "./dates";
import { cameFrom } from "./changes";
import { dayPartOf, localDay, localPart } from "./dayparts";
import { plain } from "./text";
import type { ActivityEvent, Category, DayPart, EffortLevel, Habit, HabitInput, HabitLog, HabitPlan, HabitRule, Measure, Repeat, Routine, RoutineLog, Snapshot, Stored } from "./types";

/* Everything that is worked out about habits. The interface, Next Move, the calendar and the assistant all ask here. Days are calendar dates, so clock changes cannot move them. */

type Logs = Record<string, HabitLog>;
export const logId = (id: string, day: string) => `${id}@${day}`;
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
export const ruleOf = (over: Partial<HabitRule> & Pick<HabitRule, "kind">): HabitRule => ({ days: EVERY_DAY, every: 2, times: 3, min: 7, max: 10, ...over });
/** "Once every ten days" is a window, not a deadline. */
export const windowFor = (max: number) => ruleOf({ kind: "flexible", min: Math.max(1, Math.round(max * 0.7)), max });

// --- History -------------------------------------------------------------------

const byDay = (a: HabitLog, b: HabitLog) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
/** The index of the collection this one came from, with only the habits that changed done again. */
function moved(logs: Logs): Map<string, HabitLog[]> | null {
  const from = cameFrom.get(logs), before = from && cache.get(from.base as Logs);
  if (!before) return null;
  const index = new Map(before), ids = new Set(from.ids);
  for (const habitId of new Set(from.ids.flatMap((id) => [logs[id]?.habitId ?? [], (from.base as Logs)[id]?.habitId ?? []].flat()))) {
    const list = [...(before.get(habitId) ?? []).filter((log) => !ids.has(log.id)), ...from.ids.flatMap((id) => (logs[id]?.habitId === habitId ? [logs[id]] : []))].sort(byDay);
    if (list.length) index.set(habitId, list); else index.delete(habitId);
  }
  return index;
}
const cache = new WeakMap<Logs, Map<string, HabitLog[]>>();
/** The records of a habit, oldest first. */
export function historyOf(logs: Logs, habitId: string): HabitLog[] {
  let index = cache.get(logs);
  if (!index) {
    index = moved(logs) ?? new Map();
    if (!index.size) { for (const log of Object.values(logs)) { const list = index.get(log.habitId); if (list) list.push(log); else index.set(log.habitId, [log]); } for (const list of index.values()) list.sort(byDay); }
    cache.set(logs, index);
  }
  return index.get(habitId) ?? [];
}
export const logOn = (logs: Logs, habitId: string, day: string): HabitLog | undefined => logs[logId(habitId, day)];
export const planAt = (habit: Habit, day: string): HabitPlan => habit.plans.findLast((plan) => plan.from <= day) ?? habit.plans[0]!;
export const pausedOn = (habit: Habit, day: string) => habit.pauses.some((pause) => pause.from <= day && (pause.to === null || day < pause.to));
export const isLive = (habit: Habit, day: string) => habit.status === "active" && !pausedOn(habit, day);
const lastBefore = (history: HabitLog[], day: string) => history.findLast((log) => log.state === "done" && log.day < day)?.day ?? null;
/** Different days it was done in the week of `day`, up to but not including `before`. */
export const doneInWeek = (history: HabitLog[], day: string, before = "9999") => { const monday = mondayOf(day), sunday = addDays(monday, 6); return history.filter((log) => log.state === "done" && log.day >= monday && log.day <= sunday && log.day < before).length; };
export const amountOf = (log: HabitLog | undefined) => (log?.entries ?? []).reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
export const levelOf = (log: HabitLog | undefined): EffortLevel | null => (["full", "mid", "min"] as const).find((level) => log?.entries.some((entry) => entry.level === level)) ?? null;

// --- Recurrence ----------------------------------------------------------------

/** Weekdays and intervals follow the same engine as repeating tasks. */
const asRepeat = (rule: HabitRule): Repeat => ({ kind: rule.kind === "weekdays" ? "weekdays" : "every", days: rule.days, every: rule.every, monthDay: 1 });

/** The day from which it is wanted again, when it goes by weeks or months. It counts from the usual day nearest to the last time, so doing it a little early or late does not move the rest. */
function wantedFrom(rule: HabitRule, last: string | null, start: string): string {
  if (rule.kind === "months") {
    const { monthDay } = rule;
    if (monthDay === undefined) return last ? addDays(addMonths(last, rule.every), -7) : start;
    if (!last) { const here = addMonths(start, 0, monthDay); return here >= start ? here : addMonths(start, 1, monthDay); }
    const near = [-1, 0, 1].map((month) => addMonths(last, month, monthDay)).sort((a, b) => Math.abs(daysBetween(a, last)) - Math.abs(daysBetween(b, last)))[0]!;
    return addMonths(near, rule.every, monthDay);
  }
  const usual = rule.on?.[0];
  if (usual === undefined) return last ? addDays(last, rule.every * 6) : start;
  if (!last) return addDays(start, (usual - weekday(start) + 7) % 7);
  const after = (weekday(last) - usual + 7) % 7;
  return addDays(last, (after <= 3 ? -after : 7 - after) + rule.every * 7);
}
/** So many times a week, better on some days and with rest in between. A day that did not work out moves to the next one, only within its week. */
function wantedInWeek(rule: HabitRule, history: HabitLog[], day: string): boolean {
  const done = doneInWeek(history, day, day), last = lastBefore(history, day);
  if (done >= rule.times || (rule.gap && last && daysBetween(last, day) < rule.gap)) return false;
  if (!rule.on?.length) return true;
  const monday = mondayOf(day), gone = rule.on.filter((usual) => addDays(monday, (usual + 6) % 7) <= day).length;
  return gone + Math.max(0, rule.times - rule.on.length) > done;
}
/** One of the days chosen for it, not just a day that would do. */
export const isUsualDay = (rule: HabitRule, day: string) => (rule.kind === "weekly" || rule.kind === "weeks" ? !!rule.on?.includes(weekday(day)) : rule.kind === "months" ? !!rule.monthDay && addMonths(day, 0, rule.monthDay) === day : rule.kind === "weekdays" || rule.kind === "every");

/** Whether it is one of the days for it. What was not done before never adds up: the answer is yes or no. */
export function isDue(habit: Habit, history: HabitLog[], day: string): boolean {
  if (!isLive(habit, day) || day < habit.startDay) return false;
  const { rule } = planAt(habit, day), last = lastBefore(history, day);
  switch (rule.kind) {
    case "weekdays": return rule.days.includes(weekday(day));
    case "every": return !last || day >= nextOccurrence(asRepeat(rule), last);
    case "weekly": return wantedInWeek(rule, history, day);
    case "weeks": case "months": return day >= wantedFrom(rule, last, habit.startDay);
    case "flexible": return !last || day >= addDays(last, rule.min);
  }
}
/** The next day that suits it, from `today`, or null while it rests. For "flexible", the start of the good moment. */
export function nextDay(habit: Habit, history: HabitLog[], today: string): string | null {
  if (habit.status !== "active") return null;
  const rest = habit.pauses.find((pause) => pause.from <= today && (pause.to === null || today < pause.to));
  if (rest && !rest.to) return null;
  const settled = history.some((log) => log.day === today && log.state !== "partial");
  let from = rest?.to ?? (settled ? addDays(today, 1) : today);
  if (from < habit.startDay) from = habit.startDay;
  const { rule } = planAt(habit, from);
  const last = history.findLast((log) => log.state === "done" && log.day <= today)?.day ?? null;
  switch (rule.kind) {
    case "weekdays": return rule.days.length ? currentDay(asRepeat(rule), addDays(from, -7), from) : null;
    case "every": { const next = last ? nextOccurrence(asRepeat(rule), last) : from; return next > from ? next : from; }
    case "weeks": case "months": { const next = wantedFrom(rule, last, habit.startDay); return next > from ? next : from; }
    case "weekly": if (rule.on?.length || rule.gap) { for (let ahead = 0; ahead < 21; ahead++) if (wantedInWeek(rule, history, addDays(from, ahead))) return addDays(from, ahead); return null; } else { const monday = addDays(mondayOf(today), 7); return doneInWeek(history, from) >= rule.times && from < monday ? monday : from; }
    case "flexible": { const next = last ? addDays(last, rule.min) : from; return next > from ? next : from; }
  }
}
/** Done and wanted this week. `target` is null when the rule does not count by weeks. Past weeks use the rule they ended with. */
export function weekOf(habit: Habit, history: HabitLog[], day: string): { done: number; target: number | null } {
  const monday = mondayOf(day), { rule } = planAt(habit, addDays(monday, 6));
  const target = rule.kind === "weekly" ? rule.times : rule.kind === "weekdays" ? Array.from({ length: 7 }, (_, index) => addDays(monday, index)).filter((item) => { const plan = planAt(habit, item).rule; return plan.kind !== "weekdays" || plan.days.includes(weekday(item)); }).length : null;
  return { done: doneInWeek(history, day), target };
}

const WEEKDAY = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const betterOn = (on: number[] | undefined) => (on?.length ? `, mejor ${new Intl.ListFormat("es-ES").format(byWeek(on).map((day) => WEEKDAY[day]!))}` : "");
const byWeek = (days: number[]) => [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
const WEEKDAYS = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];
export function ruleText(rule: HabitRule): string {
  switch (rule.kind) {
    case "weekdays": {
      const days = byWeek(rule.days);
      return days.length === 7 ? "Cada día" : days.join() === "1,2,3,4,5" ? "De lunes a viernes" : days.join() === "6,0" ? "Los fines de semana" : `Los ${new Intl.ListFormat("es-ES").format(days.map((day) => WEEKDAYS[day]!))}`;
    }
    case "every": return rule.every === 1 ? "Cada día" : `Cada ${rule.every} días desde la última vez`;
    case "weekly": return `${rule.times === 1 ? "Una vez por semana" : `${rule.times} veces por semana`}${betterOn(rule.on)}${!rule.gap || rule.gap < 2 ? "" : rule.gap === 2 ? ", un día sí y otro no" : `, con ${rule.gap - 1} días de descanso`}`;
    case "weeks": return `${rule.every === 1 ? "Una vez por semana" : `Cada ${rule.every} semanas`}${betterOn(rule.on)}`;
    case "months": return `${rule.every === 1 ? "Una vez al mes" : `Cada ${rule.every} meses`}${rule.monthDay ? `, hacia el día ${rule.monthDay}` : ""}`;
    case "flexible": return rule.min === rule.max ? `Cada ${rule.max} días, más o menos` : `Cada ${rule.min} a ${rule.max} días, más o menos`;
  }
}
export const measureText = (measure: Measure) => `${number(measure.target)} ${measure.unit}`;
export const number = (value: number) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(value);
export const sameRule = (a: HabitRule, b: HabitRule) => ruleText(a) === ruleText(b);
export function weekText({ done, target }: { done: number; target: number | null }): string {
  return target !== null && done <= target ? `${done} de ${target} esta semana` : done === 1 ? "1 vez esta semana" : `${done} veces esta semana`;
}

// --- Writing ---------------------------------------------------------------------

/** The rule or amount that applies from `day`. What was before stays before. */
export function withPlan(habit: Habit, patch: Partial<Omit<HabitPlan, "from">>, day: string): Habit {
  const next = { ...planAt(habit, day), ...patch, from: day };
  const kept = habit.plans.filter((plan) => plan.from < day);
  return { ...habit, plans: [...kept, next] };
}
export function paused(habit: Habit, from: string, to: string | null): Habit {
  return { ...habit, pauses: [...resumed(habit, from).pauses, { from, to }] };
}
export const resumed = (habit: Habit, day: string): Habit => ({ ...habit, pauses: habit.pauses.map((pause) => (pause.to === null || pause.to > day ? { ...pause, to: day } : pause)).filter((pause) => pause.to === null || pause.to > pause.from) });

/** The record of a day after something happens. Null leaves the day without a record; undefined changes nothing. */
export function nextLog(habit: Habit, before: HabitLog | undefined, day: string, input: HabitInput, tools: { now: Date; energy: ActivityEvent["energy"] }): HabitLog | null | undefined {
  const at = tools.now.toISOString();
  const { measure } = planAt(habit, day);
  const base: HabitLog = before ?? ({ id: logId(habit.id, day), rev: "", createdAt: at, example: habit.example } satisfies Stored as HabitLog);
  const entries = before?.entries ?? [];
  const save = (state: HabitLog["state"], amount: number | null | undefined = undefined, level: EffortLevel | null = null): HabitLog =>
    ({ ...base, habitId: habit.id, day, state, target: before ? before.target : measure, entries: amount === undefined ? entries : [...entries, { at, amount, level, energy: tools.energy }] });
  switch (input.do) {
    case "clear": return before ? null : undefined;
    case "skip": return entries.length || before ? undefined : save("skipped");
    case "enough": return before?.state === "done" ? undefined : save("done", entries.length ? undefined : null);
    case "partial": return before?.state === "done" ? undefined : save("partial", null);
    case "done": {
      if (before?.state === "done" && !input.amount && (!input.level || entries.some((entry) => entry.level === input.level))) return undefined;
      return save("done", input.amount ?? null, input.level ?? null);
    }
    case "add": {
      if (!(input.amount > 0)) return undefined;
      const target = (before ? before.target : measure)?.target ?? 0;
      return save(before?.state === "done" || amountOf(before) + input.amount >= target ? "done" : "partial", input.amount);
    }
  }
}

// --- Routines --------------------------------------------------------------------

export const routinesWith = (routines: Record<string, Routine>, habitId: string) => Object.values(routines).filter((routine) => routine.status !== "archived" && routine.habitIds.includes(habitId));
export const isRoutineDay = (routine: Routine, day: string) => routine.status === "active" && routine.days.includes(weekday(day));
type World = Pick<Snapshot, "habits" | "habitLogs" | "routineLogs">;
export interface RoutineDay { habits: Habit[]; /** Those that count for the total: due that day, or done anyway. */ counted: Habit[]; done: number; total: number; percent: number; closed: boolean; started: boolean; pending: Habit[] }
export const dueIn = (routine: Routine, world: Pick<Snapshot, "habits" | "habitLogs">, day: string) => routine.habitIds.filter((id) => world.habits[id] && isDue(world.habits[id], historyOf(world.habitLogs, id), day));

export function routineDay(routine: Routine, world: World, day: string): RoutineDay {
  const saved: RoutineLog | undefined = world.routineLogs[logId(routine.id, day)];
  const habits = (saved?.habitIds ?? routine.habitIds).flatMap((id) => world.habits[id] ?? []).filter((habit) => saved || habit.status === "active");
  const due = new Set(saved?.due ?? dueIn(routine, world, day));
  const state = (habit: Habit) => logOn(world.habitLogs, habit.id, day)?.state;
  const counted = habits.filter((habit) => due.has(habit.id) || state(habit) === "done");
  const done = counted.filter((habit) => state(habit) === "done").length;
  return { habits, counted, done, total: counted.length, percent: counted.length ? Math.floor((done / counted.length) * 100 + 1e-9) : 0, closed: !!saved?.closed, started: !!saved, pending: counted.filter((habit) => !state(habit) || state(habit) === "partial") };
}
/** Whether it is the moment for a routine. */
export function isMoment(routine: Routine, now: Date): boolean {
  if (!isRoutineDay(routine, dayOf(now))) return false;
  if (routine.time) { const away = toMinutes(timeOf(now)) - toMinutes(routine.time); return away >= -30 && away <= 120; }
  return routine.part === null || routine.part === dayPartOf(now);
}
/** The moment that a name says by itself. Null when it says none: it is not made up. */
export function partIn(name: string): DayPart | null {
  const flat = plain(name);
  return /\b(noche|dormir|acostar\w*|cenar?)\b/.test(flat) ? "evening" : /\b(manana|mananas|desayun\w*|despert\w*|levantar\w*)\b/.test(flat) ? "morning" : /\b(tarde|tardes|mediodia|comer|comida|merienda)\b/.test(flat) ? "afternoon" : null;
}
export const PART_TEXT: Record<DayPart, string> = { morning: "Por la mañana", afternoon: "Por la tarde", evening: "Por la noche" };
const order = (routine: Routine) => (routine.time ? toMinutes(routine.time) : { morning: 480, afternoon: 900, evening: 1260 }[routine.part as DayPart] ?? 720);
export const byMoment = (a: Routine, b: Routine) => order(a) - order(b) || a.createdAt.localeCompare(b.createdAt);

// --- Today -----------------------------------------------------------------------

export interface TodayHabits { routines: Routine[]; /** Loose ones that suit today, not settled yet. */ open: Habit[]; settled: Habit[] }
const FIRST = { weekdays: 0, every: 0, weekly: 1, weeks: 1, months: 1, flexible: 2 };
/** What makes sense today. A routine's habits are shown inside it, not twice. */
export function habitsToday(snapshot: Pick<Snapshot, "habits" | "habitLogs" | "routines" | "routineLogs">, now: Date): TodayHabits {
  const today = dayOf(now);
  const routines = Object.values(snapshot.routines).filter((routine) => isRoutineDay(routine, today)).sort((a, b) => Number(isMoment(b, now)) - Number(isMoment(a, now)) || byMoment(a, b));
  const inside = new Set(routines.flatMap((routine) => routine.habitIds));
  const loose = Object.values(snapshot.habits).filter((habit) => !inside.has(habit.id) && habit.status === "active");
  const state = (habit: Habit) => logOn(snapshot.habitLogs, habit.id, today)?.state;
  const settled = loose.filter((habit) => state(habit) === "done" || state(habit) === "skipped");
  const open = loose.filter((habit) => !settled.includes(habit) && isLive(habit, today) && (state(habit) === "partial" || isDue(habit, historyOf(snapshot.habitLogs, habit.id), today)))
    .sort((a, b) => FIRST[planAt(a, today).rule.kind] - FIRST[planAt(b, today).rule.kind] || (a.time ?? "99").localeCompare(b.time ?? "99") || a.createdAt.localeCompare(b.createdAt));
  return { routines, open, settled };
}
/** Between midnight and four, "today" may still be last night. */
export const isSmallHours = (now: Date) => hourOf(now) < 4;

/** Medicines and treatments are recorded, never negotiated: no smaller versions, no changes of rhythm, no suggestions. */
export const isTreatment = (name: string) => /\b(medic(acion|ament\w*|ina\w*)|pastill\w*|pildora\w*|antibiotic\w*|tratamiento|dosis|insulina|inyecci\w*|jarabe|inhalador|anticoncep\w*|ansiolitic\w*|antidepresiv\w*|ibuprofeno|paracetamol|colirio|rehabilitacion)\b/.test(plain(name));

// --- The two sources of what was done, together --------------------------------------

const joined = new WeakMap<Logs, { events: Snapshot["events"]; list: ActivityEvent[] }>();
const spread = new WeakMap<HabitLog, { category: Category | null; list: ActivityEvent[] }>();
function entriesOf(log: HabitLog, category: Category | null): ActivityEvent[] {
  if (log.state === "skipped" || log.imported) return [];
  const hit = spread.get(log);
  if (hit && hit.category === category) return hit.list;
  const list = log.entries.flatMap((entry, index): ActivityEvent[] => dayOf(new Date(entry.at)) === log.day ? [{ id: `${log.id}#${index}`, rev: "", createdAt: entry.at, example: log.example, type: log.state === "done" ? "micro_done" : "partial", taskId: null, category, energy: entry.energy, minutes: null }] : []);
  spread.set(log, { category, list });
  return list;
}
/** Task events plus habit records, as one list. Records written on another day say nothing about the hour. */
export function activityOf(snapshot: Pick<Snapshot, "events" | "habitLogs" | "habits">): ActivityEvent[] {
  const hit = joined.get(snapshot.habitLogs);
  if (hit?.events === snapshot.events) return hit.list;
  const list = Object.values(snapshot.events);
  for (const log of Object.values(snapshot.habitLogs)) for (const event of entriesOf(log, snapshot.habits[log.habitId]?.category ?? null)) list.push(event);
  joined.set(snapshot.habitLogs, { events: snapshot.events, list });
  return list;
}

// --- Rhythm ------------------------------------------------------------------------

export interface Rhythm { total: number; weeks: number; perWeek: number | null; interval: number | null; part: DayPart | "night" | null; /** Enough real data to say something. */ ready: boolean; /** A calmer rule that matches what really happens. */ offer: HabitRule | null }
/** Observations about what was done. It never says what was not. */
/** Enough records to say something. */
export function knowsRhythm(habit: Habit, history: HabitLog[], today: string): boolean {
  const useful = history.filter((log) => log.state !== "skipped");
  return !habit.example && !!useful[0] && daysBetween(useful[0].day, today) >= 14 && useful.length >= 10;
}
export function rhythmOf(habit: Habit, history: HabitLog[], today: string): Rhythm {
  const done = history.filter((log) => log.state === "done"), useful = history.filter((log) => log.state !== "skipped");
  const weeks = new Set(useful.map((log) => mondayOf(log.day)));
  const first = useful[0]?.day;
  const ready = knowsRhythm(habit, useful, today);
  // Rest is not part of the rhythm, so gaps with a pause inside are left out.
  const gaps = done.slice(1).flatMap((log, index) => { const from = done[index]!.day; return habit.pauses.some((pause) => pause.from < log.day && (pause.to === null || pause.to > from)) ? [] : [daysBetween(from, log.day)]; }).sort((a, b) => a - b);
  const interval = gaps.length ? gaps[Math.floor(gaps.length / 2)]! : null;
  const full: number[] = [];
  for (let back = 1; back <= 8; back++) {
    const monday = addDays(mondayOf(today), -7 * back);
    if (!first || monday < mondayOf(first)) break;
    if (!Array.from({ length: 7 }, (_, index) => addDays(monday, index)).some((day) => pausedOn(habit, day))) full.push(doneInWeek(history, monday));
  }
  const perWeek = full.length ? full.reduce((sum, value) => sum + value, 0) / full.length : null;
  const parts = new Map<DayPart | "night", number>(); let timed = 0;
  for (const log of useful) for (const entry of log.entries) if (localDay(entry.at) === log.day) { const part = localPart(entry.at); parts.set(part, (parts.get(part) ?? 0) + 1); timed++; }
  const top = [...parts].sort((a, b) => b[1] - a[1])[0];
  const { rule } = planAt(habit, today);
  let offer: HabitRule | null = null;
  if (ready && !isTreatment(habit.name)) {
    if (rule.kind === "every" && interval !== null && interval > rule.every && interval >= rule.every * 1.25) offer = { ...rule, every: interval };
    if (rule.kind === "weekly" && perWeek !== null && full.length >= 2 && Math.max(1, Math.round(perWeek)) < rule.times) offer = { ...rule, times: Math.max(1, Math.round(perWeek)) };
  }
  return { total: done.length, weeks: weeks.size, perWeek, interval, part: top && timed >= 10 && top[1] / timed >= 0.5 ? top[0] : null, ready, offer };
}

/** Whether a frequency is the one the user's own rhythm suggests. */
export function fitsRhythm(habit: Habit, snapshot: Pick<Snapshot, "habitLogs">, rule: HabitRule, today: string): boolean {
  const { offer } = rhythmOf(habit, historyOf(snapshot.habitLogs, habit.id), today);
  return !!offer && !habit.example && offer.kind === rule.kind && offer.every === rule.every && offer.times === rule.times;
}
