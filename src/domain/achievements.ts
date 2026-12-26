import { addDays, mondayOf } from "./dates";
import { historyOf, knowsRhythm, planAt, routineDay } from "./habits";
import { achievementId, REWARDS } from "./recognition";
import type { EventType, Habit, HabitRule, Snapshot } from "./types";

/** Computed from real records, examples aside. `total` above 1 can be shown as progress. */
export interface Advance { done: number; total: number }
export const ACHIEVEMENT_GROUPS = ["Empezar", "Hábitos y rutinas", "Proyectos", "Volver y adaptarse", "Conocerte", "Sorpresas"] as const;
export interface Achievement {
  id: string;
  name: string;
  /** What it is for, written so it reads well before and after. */
  text: string;
  group: (typeof ACHIEVEMENT_GROUPS)[number];
  /** Not listed until it arrives. */
  surprise?: boolean;
  check(snapshot: Snapshot, today: string): Advance;
  /** A single record of these is enough by itself, so only the ones that have just changed can bring it. */
  one?: Names;
  /** It needs several records together, and only these collections can bring it. */
  reads?: Names;
}
type Names = readonly (keyof Snapshot)[];

const once = (happened: boolean): Advance => ({ done: happened ? 1 : 0, total: 1 });
function some<T extends { example: boolean }>(records: Record<string, T>, test: (record: T) => boolean): boolean {
  for (const id in records) { const record = records[id]!; if (!record.example && test(record)) return true; }
  return false;
}
const event = (snapshot: Snapshot, type: EventType) => once(some(snapshot.events, (item) => item.type === type));
const PROGRESS = new Set<EventType>(["micro_done", "partial", "task_done"]);

/** How many days of a week fulfil a rule. */
export function daysWanted(rule: HabitRule): number {
  return rule.kind === "weekdays" ? rule.days.length : rule.kind === "weekly" ? rule.times : rule.kind === "weeks" || rule.kind === "months" ? 1 : Math.max(1, Math.floor(7 / (rule.kind === "every" ? rule.every : rule.max)));
}
function weeksInRhythm(habit: Habit, snapshot: Snapshot): number {
  const days = new Map<string, Set<string>>();
  for (const log of historyOf(snapshot.habitLogs, habit.id)) if (log.state === "done" && !log.imported) { const monday = mondayOf(log.day); days.set(monday, (days.get(monday) ?? new Set()).add(log.day)); }
  return [...days].filter(([monday, done]) => done.size >= daysWanted(planAt(habit, addDays(monday, 6)).rule)).length;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "primer-paso", one: ["tasks"], name: "Primer paso", text: "Hacer un paso de una tarea.", group: "Empezar", check: (snapshot) => once(some(snapshot.tasks, (task) => task.microactions.some((step) => step.doneAt))) },
  { id: "romper-barrera", reads: ["events"], name: "Romper la barrera", text: "Avanzar en algo que habías dejado para otro momento.", group: "Empezar", check(snapshot) {
    const postponed = new Map<string, string>();
    for (const item of Object.values(snapshot.events)) if (item.type === "postponed" && item.taskId && !item.example) { const known = postponed.get(item.taskId); if (!known || item.createdAt < known) postponed.set(item.taskId, item.createdAt); }
    return once(postponed.size > 0 && some(snapshot.events, (item) => PROGRESS.has(item.type) && !!item.taskId && item.createdAt > (postponed.get(item.taskId) ?? "9")));
  } },
  { id: "pequenas-victorias", reads: ["tasks"], name: "Pequeñas victorias", text: "Hacer 25 pasos, del tamaño que sean.", group: "Empezar", check(snapshot) {
    // Steps of deleted tasks still count: their reward stays.
    let done = 0;
    for (const task of Object.values(snapshot.tasks)) if (!task.example) for (const step of task.microactions) if (step.doneAt && !snapshot.rewards[`step:${step.id}`]) done++;
    for (const reward of Object.values(snapshot.rewards)) if (reward.reason === "step" && !reward.example && reward.points > REWARDS.half) done++;
    return { done: Math.min(25, done), total: 25 };
  } },

  { id: "primer-habito", one: ["habitLogs"], name: "Primer hábito", text: "Apuntar un hábito por primera vez.", group: "Hábitos y rutinas", check: (snapshot) => once(some(snapshot.habitLogs, (log) => log.state !== "skipped" && !log.imported)) },
  { id: "a-tu-manera", reads: ["routineLogs", "habitLogs"], name: "A tu manera", text: "Terminar una rutina por hoy con solo una parte hecha.", group: "Hábitos y rutinas", check: (snapshot) => once(some(snapshot.routineLogs, (log) => { const routine = log.closed && snapshot.routines[log.routineId]; if (!routine) return false; const { done, total } = routineDay(routine, snapshot, log.day); return done > 0 && done < total; })) },
  { id: "rutina-completa", one: ["rewards"], name: "Rutina completa", text: "Hacer todos los pasos de una rutina.", group: "Hábitos y rutinas", check: (snapshot) => once(some(snapshot.rewards, (reward) => reward.reason === "routine")) },
  { id: "ritmo-propio", one: ["habits"], name: "Ritmo propio", text: "Llevar un hábito con la frecuencia que elegiste durante cuatro semanas, seguidas o no.", group: "Hábitos y rutinas", check: (snapshot) => ({ done: Math.min(4, Math.max(0, ...Object.values(snapshot.habits).filter((habit) => !habit.example).map((habit) => weeksInRhythm(habit, snapshot)))), total: 4 }) },

  { id: "organizar-caos", one: ["events"], name: "Organizar el caos", text: "Soltar lo que tenías en la cabeza y guardar la lista.", group: "Proyectos", check: (snapshot) => event(snapshot, "organized") },
  { id: "en-marcha", one: ["rewards"], name: "En marcha", text: "Avanzar por primera vez en un proyecto.", group: "Proyectos", check: (snapshot) => once(some(snapshot.rewards, (reward) => !!reward.projectId && (reward.reason === "step" || reward.reason === "task"))) },
  { id: "paso-a-paso", reads: ["tasks"], name: "Paso a paso", text: "Llegar a la mitad de un proyecto de al menos cuatro tareas.", group: "Proyectos", check(snapshot) {
    const counts = new Map<string, { done: number; all: number }>();
    for (const task of Object.values(snapshot.tasks)) if (task.projectId && !task.example && task.status !== "archived") { const count = counts.get(task.projectId) ?? { done: 0, all: 0 }; count.all++; if (task.status === "done") count.done++; counts.set(task.projectId, count); }
    return once([...counts.values()].some(({ done, all }) => all >= 4 && done * 2 >= all));
  } },
  { id: "objetivo-alcanzado", one: ["rewards"], name: "Objetivo alcanzado", text: "Terminar un proyecto con algo hecho dentro.", group: "Proyectos", check: (snapshot) => once(some(snapshot.rewards, (reward) => reward.reason === "project")) },

  { id: "volver-a-empezar", one: ["rewards"], name: "Volver a empezar", text: "Hacer algo después de un descanso.", group: "Volver y adaptarse", check: (snapshot) => once(some(snapshot.rewards, (reward) => reward.reason === "return")) },
  { id: "sin-presion", one: ["events", "habitLogs"], name: "Sin presión", text: "Avanzar en algo con la energía baja.", group: "Volver y adaptarse", check: (snapshot) => once(some(snapshot.events, (item) => PROGRESS.has(item.type) && item.energy === "low") || some(snapshot.habitLogs, (log) => log.state !== "skipped" && !log.imported && log.entries.some((entry) => entry.energy === "low"))) },
  { id: "un-paso-basta", one: ["habitLogs", "tasks"], name: "Un paso basta", text: "Hacer algo en su versión mínima.", group: "Volver y adaptarse", check: (snapshot) => once(some(snapshot.habitLogs, (log) => log.entries.some((entry) => entry.level === "min")) || some(snapshot.tasks, (task) => task.microactions.some((step) => step.level === "min" && step.doneAt))) },
  { id: "adaptarse", one: ["events"], name: "Adaptarse también cuenta", text: "Reorganizar lo pendiente desde el modo rescate.", group: "Volver y adaptarse", check: (snapshot) => event(snapshot, "adapted") },

  { id: "primer-descubrimiento", one: ["habits"], name: "Primer descubrimiento", text: "Reunir lo suficiente para que «Mi ritmo» te cuente algo de un hábito.", group: "Conocerte", check: (snapshot, today) => once(Object.values(snapshot.habits).some((habit) => !habit.example && knowsRhythm(habit, historyOf(snapshot.habitLogs, habit.id), today))) },
  { id: "conocerte-mejor", one: ["memories"], name: "Conocerte mejor", text: "Confirmar algo que la app ha notado de ti.", group: "Conocerte", check: (snapshot) => once(some(snapshot.memories, (memory) => memory.source === "pattern" && memory.status === "accepted")) },
  { id: "mi-propio-ritmo", one: ["events"], name: "Mi propio ritmo", text: "Ajustar un hábito al ritmo que de verdad te sale.", group: "Conocerte", check: (snapshot) => event(snapshot, "own_rhythm") },

  { id: "hola", one: ["events"], name: "Hola", text: "Saludar al ajolote.", group: "Sorpresas", surprise: true, check: (snapshot) => event(snapshot, "greeted") },
  { id: "cambio-de-planes", one: ["events"], name: "Cambio de planes", text: "Mover un plan a otro día. También es organizarse.", group: "Sorpresas", surprise: true, check: (snapshot) => event(snapshot, "replanned") },
];

export const achievementOf = (id: string | null) => ACHIEVEMENTS.find((item) => item.id === id);
export interface AchievementView { item: Achievement; /** The day it arrived, or null. */ day: string | null; advance: Advance | null }
/** What the page shows. Surprises only once they are here. */
export function achievementsOf(snapshot: Snapshot, today: string): AchievementView[] {
  return ACHIEVEMENTS.flatMap((item): AchievementView[] => {
    const reward = snapshot.rewards[achievementId(item.id)];
    if (reward) return [{ item, day: reward.day, advance: null }];
    return item.surprise ? [] : [{ item, day: null, advance: item.check(snapshot, today) }];
  });
}
