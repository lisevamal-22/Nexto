import { entriesBetween } from "./calendar";
import { addDays, clock, dayOf, instantOf, mondayOf, relativeDay, timeOf, weekday } from "./dates";
import { historyOf, isDue, isRoutineDay, isTreatment, logOn, routineDay } from "./habits";
import { hoursOn, preferencesOf } from "./preferences";
import { isOpen, isResting } from "./progress";
import { lowerFirst } from "./text";
import type { Notice, NoticeKind, Preferences, Reminder, Snapshot, Task } from "./types";

/**
 * What to tell the user, worked out each time from the present records. Nothing is queued: when a date moves or
 * something is done, there is nothing old to cancel. Only what was given is stored, with an id that says what it is
 * about and when, so nobody gets it twice. All of it happens while the app is open: there is no server.
 */
export interface Due {
  id: string;
  kind: NoticeKind;
  of: Notice["of"];
  recordId: string | null;
  name: string;
  text: string;
  /** When it was meant to be, and when it may be given once quiet hours are over. */
  natural: number;
  at: number;
  /** From then on it is of no use. */
  until: number;
  /** The user chose the time: quiet hours, the daily maximum and the pauses between notices do not apply. */
  byHand: boolean;
  treatment: boolean;
  /** Not worth keeping when it went by with the app closed. */
  passing: boolean;
}
type World = Pick<Snapshot, "tasks" | "blocks" | "projects" | "habits" | "habitLogs" | "routines" | "routineLogs" | "notices" | "preferences">;

const MINUTE = 60_000;
/** A tab asleep for longer than this did not see the time pass, so it stays quiet about it. */
export const LATE = 5 * MINUTE;
const GAP = 10 * MINUTE;
const MOST_MISSED = 5;

// --- Quiet hours ------------------------------------------------------------------

type Quiet = Pick<Preferences, "quiet" | "quietStart" | "quietEnd">;
export const isQuietTime = ({ quiet, quietStart, quietEnd }: Quiet, time: string) => quiet && (quietStart < quietEnd ? time >= quietStart && time < quietEnd : time >= quietStart || time < quietEnd);
function quietEndAfter({ quietEnd }: Quiet, instant: number): number {
  const day = dayOf(new Date(instant)), end = Date.parse(instantOf(day, quietEnd));
  return end > instant ? end : Date.parse(instantOf(addDays(day, 1), quietEnd));
}
export function isSilenced({ silence }: Pick<Preferences, "silence">, now: number): boolean {
  return !!silence && now >= Date.parse(silence.from) && (silence.until === null || now < Date.parse(silence.until));
}

// --- Which kinds -------------------------------------------------------------------

function wants(preferences: Preferences, due: Pick<Due, "kind" | "treatment">): boolean {
  if (!preferences.reminders) return false;
  if (preferences.noticeLevel === "important") return due.treatment || due.kind === "appointment" || due.kind === "deadline";
  if (due.kind === "review" || preferences.noticeLevel === "all") return true;
  return { mine: preferences.noticeMine, appointment: preferences.noticeAppointments, deadline: preferences.noticeDeadlines, plan: preferences.noticePlans, award: preferences.noticeAwards }[due.kind];
}

// --- What there is ------------------------------------------------------------------

/** "Leer" fits inside a sentence. Anything else is quoted. */
const invitation = (name: string) => (/^\p{L}+(ar|er|ir|arme|erme|irme)\b/iu.test(name) ? lowerFirst(name).replace(/^(\p{L}+)me\b/u, "$1te") : `un rato de «${name}»`);
const onDay = (reminder: Reminder, day: string) => !reminder.days || reminder.days.includes(weekday(day));
export const DAILY = "dia", WEEKLY = "semana";

/** Everything whose moment falls between two instants, in order, whether or not it was given. Examples never count. */
export function duesBetween(world: World, from: number, now: number): Due[] {
  const preferences = preferencesOf(world), today = dayOf(new Date(now)), first = dayOf(new Date(from));
  const dues: Due[] = [];
  const midnight = (day: string) => Date.parse(instantOf(addDays(day, 1), "00:00"));
  function add(due: Omit<Due, "at" | "natural" | "byHand" | "treatment" | "passing"> & Partial<Due>, day: string, time: string, wait = false) {
    const natural = due.natural ?? Date.parse(instantOf(day, time));
    const full: Due = { byHand: false, treatment: false, passing: false, ...due, natural, at: natural };
    if (!wants(preferences, full)) return;
    const exempt = full.treatment || (full.byHand && !wait);
    if (!exempt && isQuietTime(preferences, timeOf(new Date(natural)))) {
      if (preferences.quietAfter === "drop") return;
      full.at = quietEndAfter(preferences, natural);
    }
    if (full.at > from && full.at <= now && full.until > full.at) dues.push(full);
  }

  // Quiet hours can hold something from the day before.
  const days: string[] = [];
  for (let day = addDays(first < addDays(today, -3) ? addDays(today, -3) : first, -1); day <= today; day = addDays(day, 1)) days.push(day);

  for (const routine of Object.values(world.routines)) {
    const { reminder } = routine;
    if (!reminder || routine.example || !isRoutineDay(routine, today) || !onDay(reminder, today)) continue;
    const { closed, pending } = routineDay(routine, world, today);
    if (!closed && pending.length) add({ id: `mine|${routine.id}|${today}T${reminder.time}`, kind: "mine", of: "routine", recordId: routine.id, name: routine.name, text: `¿Te apetece empezar «${routine.name}»?`, until: midnight(today), byHand: true }, today, reminder.time, reminder.wait);
  }
  for (const habit of Object.values(world.habits)) {
    const { reminder } = habit;
    if (!reminder || habit.example || !onDay(reminder, today)) continue;
    const state = logOn(world.habitLogs, habit.id, today)?.state;
    if (state === "done" || state === "skipped" || !isDue(habit, historyOf(world.habitLogs, habit.id), today)) continue;
    const treatment = isTreatment(habit.name);
    add({ id: `mine|${habit.id}|${today}T${reminder.time}`, kind: "mine", of: "habit", recordId: habit.id, name: habit.name, treatment, text: treatment ? `Es la hora de «${habit.name}».` : `¿Te apetece ${invitation(habit.versions?.min ?? habit.name)}?`, until: midnight(today), byHand: true }, today, reminder.time, reminder.wait);
  }
  const live = (task: Task) => isOpen(task) && !task.example && !isResting(task, world.projects);
  for (const task of Object.values(world.tasks)) {
    if ((!task.reminder && !task.deadline) || !live(task)) continue;
    if (task.reminder && days.includes(task.reminder.day)) add({ id: `mine|${task.id}|${task.reminder.day}T${task.reminder.time}`, kind: "mine", of: "task", recordId: task.id, name: task.title, text: `Querías acordarte de «${task.title}».`, until: Infinity, byHand: true }, task.reminder.day, task.reminder.time, task.reminder.wait);
    if (task.deadline && task.deadlineConfirmed) {
      const eve = addDays(task.deadline, -1);
      if (days.includes(eve)) add({ id: `deadline|${task.id}|${task.deadline}`, kind: "deadline", of: "task", recordId: task.id, name: task.title, text: `«${task.title}» es para ${relativeDay(task.deadline, today)}.`, until: midnight(task.deadline) }, eve, hoursOn(preferences, eve).start);
    }
  }
  if (days.length) for (const entry of entriesBetween({ tasks: world.tasks, blocks: world.blocks }, days[0]!, addDays(today, 1), today)) {
    const { task, start, day } = entry;
    if (!task || !start || !entry.open || entry.kind === "deadline" || !live(task)) continue;
    const begins = Date.parse(instantOf(day, start));
    // A forecast is the next one of a series: it only counts when it is an appointment.
    if (task.appointment) add({ id: `appointment|${task.id}|${day}T${start}`, kind: "appointment", of: "task", recordId: task.id, name: task.title, text: `«${task.title}» es a las ${clock(start)}.`, until: begins + MINUTE, natural: begins - preferences.appointmentLead * MINUTE }, day, start);
    else if (entry.kind === "plan" && day === today) add({ id: `plan|${task.id}|${day}T${start}`, kind: "plan", of: "task", recordId: task.id, name: task.title, text: `Es el rato que guardaste para «${task.title}».`, until: begins + Math.max(15, entry.minutes) * MINUTE, passing: true }, day, start);
  }
  if (preferences.dailyReview) add({ id: `review|${DAILY}|${today}`, kind: "review", of: "review", recordId: DAILY, name: "Repaso del día", text: "¿Echamos un vistazo al día? Es un momento.", until: midnight(today), byHand: true, passing: true }, today, preferences.dailyAt);
  if (preferences.weeklyReview && weekday(today) === preferences.weeklyDay) add({ id: `review|${WEEKLY}|${mondayOf(today)}`, kind: "review", of: "review", recordId: WEEKLY, name: "Repaso de la semana", text: "¿Miramos cómo ha ido la semana? Unos minutos y ya.", until: midnight(today), byHand: true, passing: true }, today, preferences.weeklyAt);

  // "Recordar más tarde" is one more moment, chosen by hand, for the same thing.
  for (const notice of Object.values(world.notices)) {
    if (!notice.again || !isLive(notice, world, now)) continue;
    const treatment = notice.of === "habit" && isTreatment(world.habits[notice.recordId!]?.name ?? "");
    add({ id: `${notice.id.split("~")[0]}~${notice.again}`, kind: notice.kind, of: notice.of, recordId: notice.recordId, name: nameOf(notice, world), text: notice.text, until: Infinity, byHand: true, treatment, natural: Date.parse(notice.again) }, "", "");
  }
  return dues.filter((due) => !world.notices[due.id]).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}
function nameOf(notice: Notice, world: World): string {
  const id = notice.recordId ?? "";
  return notice.of === "task" ? world.tasks[id]?.title ?? "" : notice.of === "habit" ? world.habits[id]?.name ?? "" : notice.of === "routine" ? world.routines[id]?.name ?? "" : notice.text;
}

// --- What happens with each one ---------------------------------------------------------

export interface Moment { /** "Empezar", rescue mode, writing or serious distress. */ busy: boolean; /** Ids that were waiting for a better moment, with the app open. */ waiting: ReadonlySet<string> }
export interface Decided { pop: Due[]; center: (Due & { missed: boolean })[]; wait: Due[] }
/** `since`: the last time any tab looked. */
export function decide(world: World, since: number, now: number, { busy, waiting }: Moment): Decided {
  const preferences = preferencesOf(world), result: Decided = { pop: [], center: [], wait: [] };
  const given = Object.values(world.notices), today = dayOf(new Date(now));
  let left = preferences.noticeMax === null ? Infinity : preferences.noticeMax - given.filter((notice) => notice.shown && notice.kind !== "mine" && notice.kind !== "award" && notice.day === today).length;
  const lastPop = Math.max(0, ...given.filter((notice) => notice.shown).map((notice) => Date.parse(notice.createdAt)));
  // What was waiting is looked for again, so if it no longer makes sense it just is not there.
  const from = waiting.size ? Math.min(since, now - 24 * 60 * MINUTE) : since;
  const missed: Due[] = [], pending: Due[] = [];
  for (const due of duesBetween(world, from, now)) {
    const waited = waiting.has(due.id);
    if (!waited && due.at <= since) continue;
    if (due.until <= now) continue;
    const late = !waited && now - due.at > LATE;
    if (isSilenced(preferences, now) && !due.treatment) { if (!due.passing) result.center.push({ ...due, missed: false }); }
    else if (late) { if (!due.passing) missed.push(due); }
    else if (busy && !due.treatment) result.wait.push(due);
    else pending.push(due);
  }
  // One that has to be now takes the others along: a single message.
  const soon = now - lastPop < GAP && !pending.some((due) => due.byHand || due.treatment || due.kind === "appointment");
  for (const due of pending) {
    const free = due.byHand || due.treatment;
    if (soon) result.wait.push(due);
    else if (!free && left <= 0) result.center.push({ ...due, missed: false });
    else { result.pop.push(due); if (!free) left--; }
  }
  const weight = (due: Due) => (due.treatment ? 0 : { appointment: 1, deadline: 2, mine: 3, plan: 4, review: 5, award: 6 }[due.kind]);
  result.center.push(...missed.sort((a, b) => weight(a) - weight(b) || b.at - a.at).slice(0, MOST_MISSED).map((due) => ({ ...due, missed: true })));
  return result;
}
export function noticeFrom(due: Due, now: Date, over: Partial<Notice> = {}): Notice {
  const when = new Date(due.at);
  return { id: due.id, rev: "", createdAt: now.toISOString(), example: false, kind: due.kind, of: due.of, recordId: due.recordId, text: due.text, day: dayOf(when), time: timeOf(when), read: false, shown: false, missed: false, again: null, removed: false, ...over };
}

/** Whether what it talks about is still to be done. */
export function isLive(notice: Pick<Notice, "of" | "kind" | "recordId" | "id">, world: Pick<Snapshot, "tasks" | "blocks" | "habits" | "habitLogs" | "routines" | "routineLogs">, now: number): boolean {
  const id = notice.recordId ?? "", today = dayOf(new Date(now));
  if (notice.of === "review") return true;
  if (notice.of === "pet") return false;
  if (notice.of === "habit") { const state = logOn(world.habitLogs, id, today)?.state; return world.habits[id]?.status === "active" && state !== "done" && state !== "skipped"; }
  if (notice.of === "routine") { const routine = world.routines[id]; return routine?.status === "active" && !routineDay(routine, world, today).closed; }
  const task = world.tasks[id];
  if (!task || !isOpen(task)) return false;
  // Moved, or gone by: "es para mañana" is no longer true.
  if (notice.kind === "deadline") { const date = notice.id.split("~")[0]!.split("|")[2]!; return task.deadline === date && today <= date; }
  if (notice.kind !== "appointment") return true;
  const [day, time] = notice.id.split("~")[0]!.split("|")[2]!.split("T");
  return now < Date.parse(instantOf(day!, time!)) + MINUTE;
}

// --- Words ------------------------------------------------------------------------------

/** One text for all, when several coincide. */
export function noticeText(notices: { text: string; name: string }[]): string {
  return notices.length === 1 ? notices[0]!.text : `Para tener en cuenta: ${new Intl.ListFormat("es-ES").format(notices.slice(0, 4).map((notice) => `«${notice.name}»`))}${notices.length > 4 ? " y algo más" : ""}.`;
}
export const nameIn = (notice: Notice, world: World) => nameOf(notice, world);
/** What a system notice says when the user has not allowed names: other people may see the screen. */
export const NEUTRAL = "Hay algo que querías recordar.";

/** "Recordar más tarde". This evening is at 20:00, and is not offered from 19:00 on. */
export function laterOptions(now: Date): { label: string; at: string }[] {
  const minutes = (amount: number) => new Date(now.getTime() + amount * MINUTE).toISOString();
  return [{ label: "En 10 minutos", at: minutes(10) }, { label: "En una hora", at: minutes(60) }, ...(timeOf(now) < "19:00" ? [{ label: "Esta noche", at: instantOf(dayOf(now), "20:00") }] : [])];
}
export const noticeHref = (notice: Pick<Notice, "of" | "recordId">, world: Pick<Snapshot, "tasks" | "habits" | "routines">): string | null => {
  const id = notice.recordId ?? "";
  switch (notice.of) {
    case "task": return world.tasks[id] ? `/tareas/${id}` : null;
    case "habit": return world.habits[id] ? `/habitos/${id}` : null;
    case "routine": return world.routines[id] ? `/habitos/rutina/${id}` : null;
    case "review": return `/repaso?de=${id}`;
    case "pet": return "/ajolote";
  }
};
/** Awards that were taken back by undoing leave no trace. */
export const isShown = (notice: Notice, snapshot: Pick<Snapshot, "rewards">) => !notice.removed && (notice.kind !== "award" || !!snapshot.rewards[notice.recordId ?? ""] );
export const awardNotice = (rewardId: string, text: string, now: Date): Notice => ({ id: `award|${rewardId}`, rev: "", createdAt: now.toISOString(), example: false, kind: "award", of: "pet", recordId: rewardId, text, day: dayOf(now), time: timeOf(now), read: false, shown: false, missed: false, again: null, removed: false });
/** Still waiting to be read. What was done, moved or belonged to another day stays in the list, but asks for nothing. */
export const isUnread = (notice: Notice, snapshot: Parameters<typeof isLive>[1] & Pick<Snapshot, "rewards">, now: number) =>
  !notice.read && notice.kind !== "award" && isShown(notice, snapshot) && (notice.recordId === null || (isLive(notice, snapshot, now) && (notice.of === "task" || notice.day === dayOf(new Date(now)))));
export const unread = (snapshot: Parameters<typeof isLive>[1] & Pick<Snapshot, "notices" | "rewards">, now: number) => Object.values(snapshot.notices).filter((notice) => isUnread(notice, snapshot, now));
/** Older ones clean themselves up. */
export const KEEP_DAYS = 30;
