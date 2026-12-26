import { addDays, daysBetween, mondayOf, weekday } from "../dates";
import { byMoment, historyOf, isTreatment, pausedOn, planAt, routineDay, ruleText, sameRule, weekOf } from "../habits";
import type { DayPart, Habit, HabitLog, Routine } from "../types";
import { localDay, localPart } from "../dayparts";
import { within, type Span } from "./facts";
import type { World } from "./metrics";
import { decimal, median, PART_NAMES, plural } from "./words";

export interface HabitWeek extends Span { done: number; half: number; /** What was wanted that week, when the rule counts by weeks. */ target: number | null; /** Not a whole week yet, or not all of it is in the period. */ cut: boolean; paused: boolean }
export interface HabitView {
  habit: Habit; treatment: boolean; done: number; half: number; skipped: number;
  rule: string; /** The frequency changed inside the period. */ changed: boolean;
  weeks: HabitWeek[]; interval: number | null; perWeek: { real: number; target: number; weeks: number } | null;
  part: string | null; weekdays: number[]; note: string;
}
const pausedBetween = (habit: Habit, from: string, to: string) => habit.pauses.some((pause) => pause.from < to && (pause.to === null || pause.to > from));
/** Days between one time and the next, without those with a pause inside. */
export function gapsOf(habit: Habit, done: HabitLog[]): { to: string; days: number }[] {
  return done.slice(1).flatMap((log, index) => { const from = done[index]!.day; return pausedBetween(habit, from, log.day) ? [] : [{ to: log.day, days: daysBetween(from, log.day) }]; });
}

export function habitView(habit: Habit, { snapshot, period }: World): HabitView {
  const history = historyOf(snapshot.habitLogs, habit.id), own = history.filter((log) => within(log.day, period));
  const done = own.filter((log) => log.state === "done"), useful = own.filter((log) => log.state !== "skipped"), treatment = isTreatment(habit.name);
  const weeks: HabitWeek[] = [];
  for (let monday = mondayOf(period.from); monday <= period.to; monday = addDays(monday, 7)) {
    const sunday = addDays(monday, 6), inside = own.filter((log) => log.day >= monday && log.day <= sunday);
    if (sunday < habit.startDay && !inside.length) continue;
    const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
    weeks.push({ from: monday, to: sunday, done: inside.filter((log) => log.state === "done").length, half: inside.filter((log) => log.state === "partial").length, target: weekOf(habit, history, monday).target, cut: monday < period.from || sunday > period.to || monday < habit.startDay, paused: days.some((day) => pausedOn(habit, day)) });
  }
  const whole = weeks.filter((week) => !week.cut && !week.paused && week.target !== null);
  const perWeek = whole.length ? { real: whole.reduce((sum, week) => sum + week.done, 0) / whole.length, target: whole.reduce((sum, week) => sum + week.target!, 0) / whole.length, weeks: whole.length } : null;
  const gaps = gapsOf(habit, done).map(({ days }) => days), interval = gaps.length >= 3 ? median(gaps) : null;
  const parts = new Map<DayPart | "night", number>(), weekdays = [0, 0, 0, 0, 0, 0, 0]; let timed = 0;
  for (const log of useful) { weekdays[(weekday(log.day) + 6) % 7]!++; const at = log.imported ? undefined : log.entries.findLast((entry) => localDay(entry.at) === log.day)?.at; if (at) { const part = localPart(at); parts.set(part, (parts.get(part) ?? 0) + 1); timed++; } }
  const top = [...parts].sort((a, b) => b[1] - a[1])[0];
  const { rule } = planAt(habit, period.to), changed = habit.plans.some((plan) => plan.from > period.from && plan.from <= period.to && !sameRule(plan.rule, planAt(habit, addDays(plan.from, -1)).rule));
  const view = { habit, treatment, done: done.length, half: useful.length - done.length, skipped: own.length - useful.length, rule: ruleText(rule), changed, weeks, interval, perWeek, part: !treatment && top && timed >= 10 && top[1] / timed >= 0.5 ? PART_NAMES[top[0]] : null, weekdays };
  return { ...view, note: treatment ? "" : noteOf(view, rule.kind) };
}
/** The frequency chosen and the real one, side by side. Nothing about which is right. */
function noteOf({ perWeek, interval, rule }: Omit<HabitView, "note">, kind: string): string {
  const chosen = rule.charAt(0).toLowerCase() + rule.slice(1);
  if ((kind === "weekly" || kind === "weekdays") && perWeek) return `Elegiste ${chosen}. En ${perWeek.weeks === 1 ? "la semana entera de este periodo" : `las ${perWeek.weeks} semanas enteras`}, ${perWeek.weeks === 1 ? plural(perWeek.real, "día", "días") : `${decimal(perWeek.real)} ${perWeek.real === 1 ? "día" : "días"} de media`}.`;
  if ((kind === "every" || kind === "flexible" || kind === "weeks" || kind === "months") && interval !== null) return `Elegiste ${chosen}. Lo habitual ha sido ${interval === 1 ? "cada día" : `cada ${decimal(interval)} días`}.`;
  return `Elegiste ${chosen}. Aún no hay bastante para compararlo.`;
}
/** In alphabetical order: this is not a ranking. */
export function habitViews(world: World): HabitView[] {
  return Object.values(world.snapshot.habits).filter((habit) => !habit.example && (habit.status === "active" || historyOf(world.snapshot.habitLogs, habit.id).some((log) => within(log.day, world.period))))
    .map((habit) => habitView(habit, world)).filter((view) => view.done + view.half + view.skipped > 0).sort((a, b) => a.habit.name.localeCompare(b.habit.name, "es"));
}

export interface RoutineStep { id: string; name: string; done: number; days: number; skipped: number; treatment: boolean }
export interface RoutineView { routine: Routine; days: { day: string; done: number; total: number; percent: number }[]; whole: number; part: number; steps: RoutineStep[]; done: number; total: number; percent: number }
/** Days when it was started. The others say nothing about it. */
export function routineView(routine: Routine, { snapshot, period }: Pick<World, "snapshot"> & { period: Span }): RoutineView {
  const steps = new Map<string, RoutineStep>(), days: RoutineView["days"] = [];
  const logs = Object.values(snapshot.routineLogs).filter((log) => log.routineId === routine.id && !log.example && within(log.day, period)).sort((a, b) => a.day.localeCompare(b.day));
  for (const { day } of logs) {
    const state = routineDay(routine, snapshot, day), stateOf = (habit: Habit) => snapshot.habitLogs[`${habit.id}@${day}`]?.state;
    if (!state.habits.some((habit) => stateOf(habit) === "done" || stateOf(habit) === "partial")) continue;
    days.push({ day, done: state.done, total: state.total, percent: state.percent });
    for (const habit of state.counted) {
      const step = steps.get(habit.id) ?? { id: habit.id, name: habit.name, done: 0, days: 0, skipped: 0, treatment: isTreatment(habit.name) };
      step.days++; if (stateOf(habit) === "done") step.done++; if (stateOf(habit) === "skipped") step.skipped++;
      steps.set(habit.id, step);
    }
  }
  const order = (id: string) => { const at = routine.habitIds.indexOf(id); return at < 0 ? 999 : at; };
  const whole = days.filter(({ done, total }) => total > 0 && done === total).length;
  return { routine, days, whole, part: days.length - whole, steps: [...steps.values()].sort((a, b) => order(a.id) - order(b.id)), done: Math.round(median(days.map((day) => day.done)) ?? 0), total: Math.round(median(days.map((day) => day.total)) ?? 0), percent: Math.round(median(days.map((day) => day.percent)) ?? 0) };
}
export const routineViews = (world: Pick<World, "snapshot"> & { period: Span }): RoutineView[] => Object.values(world.snapshot.routines).filter((routine) => !routine.example).sort(byMoment).map((routine) => routineView(routine, world)).filter((view) => view.days.length > 0);

export interface Return { habit: Habit; day: string }
/** Habits taken up again. It only says when they came back. */
export function returnsOf({ snapshot, period }: World): Return[] {
  return Object.values(snapshot.habits).filter((habit) => !habit.example && !isTreatment(habit.name)).flatMap((habit) => {
    const useful = historyOf(snapshot.habitLogs, habit.id).filter((log) => log.state !== "skipped"), gaps = gapsOf(habit, useful), usual = median(gaps.map(({ days }) => days)) ?? 7;
    return gaps.filter(({ to, days }) => within(to, period) && days >= Math.max(14, usual * 3)).map(({ to }) => ({ habit, day: to }));
  }).sort((a, b) => b.day.localeCompare(a.day));
}
/** What the user tends to do first after some days without records. Null until it has happened three times. */
export function comebacks({ facts }: Pick<World, "facts">): { text: string; times: number } | null {
  const firsts = facts.list.filter((fact, index) => index > 0 && daysBetween(facts.list[index - 1]!.day, fact.day) > 7 && !fact.treatment);
  if (firsts.length < 3) return null;
  const counts = new Map<string, number>();
  for (const { kind } of firsts) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const [top] = [...counts].sort((a, b) => b[1] - a[1]);
  return top![1] / firsts.length > 0.5 ? { text: `Cuando vuelves, sueles empezar por ${{ step: "un paso de una tarea", task: "terminar una tarea", habit: "un hábito" }[top![0]]}.`, times: firsts.length } : null;
}
