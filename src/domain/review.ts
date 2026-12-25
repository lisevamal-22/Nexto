import { entriesBetween } from "./calendar";
import { addDays, dayOf, mondayOf, weekday } from "./dates";
import { amountOf } from "./habits";
import { datePassed, isPostponed, rankTasks, worthReviewing } from "./next-move";
import { isOpen, isResting } from "./progress";
import type { Snapshot, Task } from "./types";

export interface Advance { id: string; at: string; title: string; note: string }
/** What moved forward on a day, the small things too. */
export function advancesOn(snapshot: Snapshot, day: string): Advance[] {
  const steps = Object.values(snapshot.events)
    .filter((event) => ["micro_done", "partial", "task_done"].includes(event.type) && dayOf(new Date(event.createdAt)) === day && event.taskId && snapshot.tasks[event.taskId])
    .map((event) => ({ id: event.id, at: event.createdAt, title: snapshot.tasks[event.taskId!]!.title, note: event.type === "task_done" ? "Terminada" : event.type === "partial" ? "Un rato" : "Un paso" }));
  const habits = Object.values(snapshot.habitLogs).filter((log) => log.day === day && log.state !== "skipped" && snapshot.habits[log.habitId])
    .map((log) => ({ id: log.id, at: log.entries.at(-1)?.at ?? log.createdAt, title: snapshot.habits[log.habitId]!.name, note: amountOf(log) && log.target ? `${amountOf(log)} ${log.target.unit}` : log.state === "partial" ? "Un rato" : "Hecho" }));
  return [...steps, ...habits].sort((a, b) => a.at.localeCompare(b.at));
}
/** What the user has for a day, without the example data nobody has to decide about. */
export function tasksOn(snapshot: Snapshot, day: string, now: Date): Task[] {
  const planned = entriesBetween(snapshot, day, day, dayOf(now)).flatMap((entry) => entry.task ?? []);
  const doing = day === dayOf(now) ? Object.values(snapshot.tasks).filter((task) => task.status === "doing") : [];
  return [...new Map([...planned, ...doing].map((task) => [task.id, task])).values()].filter((task) => isOpen(task) && !isPostponed(task, now) && !isResting(task, snapshot.projects));
}
export const openToday = (snapshot: Snapshot, now: Date) => tasksOn(snapshot, dayOf(now), now).filter((task) => !task.appointment && !task.example);

const MOST = 7;
/** Up to seven things that could use a decision. Nothing is said about how many more there are. */
export function toDecide(snapshot: Snapshot, now: Date): Task[] {
  const mine = Object.fromEntries(Object.entries(snapshot.tasks).filter(([, task]) => !task.example)), old = addDays(dayOf(now), -21);
  const quiet = worthReviewing(mine, now, snapshot.projects, Infinity).filter((task) => dayOf(new Date(task.createdAt)) <= old);
  return [...new Map([...datePassed(mine, now, snapshot.projects), ...quiet].map((task) => [task.id, task])).values()].slice(0, MOST);
}
/** From Thursday on, the week that matters is the next one. */
export function focusWeek(today: string): { monday: string; next: boolean } {
  const next = [0, 4, 5, 6].includes(weekday(today));
  return { monday: next ? addDays(mondayOf(today), 7) : mondayOf(today), next };
}
/** On a Monday or Tuesday, the review is about the week that has just ended. */
export const reviewedPeriod = (today: string) => ([1, 2].includes(weekday(today)) ? "semana-pasada" as const : "semana" as const);
export const focusCandidates = (snapshot: Snapshot, now: Date): Task[] => rankTasks({ tasks: Object.fromEntries(Object.entries(snapshot.tasks).filter(([, task]) => !task.example)), projects: snapshot.projects, blocks: snapshot.blocks, events: [], energy: "medium", now, includeLater: true, situation: {} }).map(({ task }) => task).slice(0, 8);

// --- One offer at the right moment ---------------------------------------------------

export type Offer = "home" | "review";
const GAP = 7;
/** At most one a week, and each one only once in a lifetime. */
export function offerFor(snapshot: Snapshot, now: Date): Offer | null {
  const me = snapshot.preferences.me, today = dayOf(now);
  if (!me?.createdAt || !me.noticesTold || me.setup === "open") return null;
  if (me.lastOffer && me.lastOffer > addDays(today, -GAP)) return null;
  const since = dayOf(new Date(me.createdAt)), offered = new Set(me.offers ?? []);
  if (!offered.has("home") && since <= addDays(today, -7)) return "home";
  if (!offered.has("review") && since <= addDays(today, -14) && !me.dailyReview && !me.weeklyReview) return "review";
  return null;
}
