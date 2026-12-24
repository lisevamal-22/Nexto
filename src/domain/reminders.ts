import { dayOf, instantAt, timeOf, weekday } from "./dates";
import { historyOf, isDue, isRoutineDay, isTreatment, logOn, routineDay } from "./habits";
import { lowerFirst } from "./text";
import type { Reminder, Snapshot } from "./types";

/** Notices exist only while the app is open in some tab. There is no server that could send them. */
export interface Notice { id: string; kind: "habit" | "routine"; name: string; text: string; treatment: boolean }
export type Snoozed = Readonly<Record<string, string>>;

const matches = (reminder: Reminder, day: string) => !reminder.days || reminder.days.includes(weekday(day));

/**
 * What to remind between two instants. A time that passed with the app closed is not sent late, and `shown`
 * holds the ones already given today.
 */
export function noticesBetween(snapshot: Pick<Snapshot, "habits" | "habitLogs" | "routines" | "routineLogs">, since: Date, now: Date, shown: ReadonlySet<string>, snoozed: Snoozed = {}): Notice[] {
  const today = dayOf(now), clock = timeOf(now), from = dayOf(since) === today ? timeOf(since) : "";
  const isNow = (id: string, reminder: Reminder) => {
    const later = snoozed[id];
    if (later) return new Date(later) > since && new Date(later) <= now;
    return !shown.has(id) && reminder.time <= clock && reminder.time > from;
  };
  const notices: Notice[] = [];
  for (const routine of Object.values(snapshot.routines)) {
    if (!routine.reminder || !isRoutineDay(routine, today) || !matches(routine.reminder, today) || !isNow(routine.id, routine.reminder)) continue;
    const { closed, pending } = routineDay(routine, snapshot, today);
    if (!closed && pending.length) notices.push({ id: routine.id, kind: "routine", name: routine.name, text: `¿Te apetece empezar «${routine.name}»?`, treatment: false });
  }
  for (const habit of Object.values(snapshot.habits)) {
    const state = logOn(snapshot.habitLogs, habit.id, today)?.state;
    if (!habit.reminder || state === "done" || state === "skipped" || !matches(habit.reminder, today) || !isNow(habit.id, habit.reminder) || !isDue(habit, historyOf(snapshot.habitLogs, habit.id), today)) continue;
    const treatment = isTreatment(habit.name);
    notices.push({ id: habit.id, kind: "habit", name: habit.name, treatment, text: treatment ? `Es la hora de «${habit.name}».` : `¿Te apetece ${invitation(habit.versions?.min ?? habit.name)}?` });
  }
  return notices;
}
/** "Leer" fits inside a sentence. Anything else is quoted. */
const invitation = (name: string) => (/^\p{L}+(ar|er|ir|arme|erme|irme)\b/iu.test(name) ? lowerFirst(name).replace(/^(\p{L}+)me\b/u, "$1te") : `un rato de «${name}»`);
/** One text for all, when several coincide. */
export const noticeText = (notices: Notice[]) => (notices.length === 1 ? notices[0]!.text : `Es buen momento para ${new Intl.ListFormat("es-ES").format(notices.map((notice) => `«${notice.name}»`))}.`);

/** "Recordar más tarde". This evening is at 20:00, and is not offered from 19:00 on. */
export function laterOptions(now: Date): { label: string; at: string }[] {
  const minutes = (amount: number) => new Date(now.getTime() + amount * 60_000).toISOString();
  return [{ label: "En 10 minutos", at: minutes(10) }, { label: "En una hora", at: minutes(60) }, ...(timeOf(now) < "19:00" ? [{ label: "Esta noche", at: instantAt(dayOf(now), 20) }] : [])];
}
