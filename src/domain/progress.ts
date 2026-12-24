import type { Microaction, Project, Snapshot, Task } from "./types";

export const isOpen = (task: Pick<Task, "status">) => task.status === "inbox" || task.status === "todo" || task.status === "doing";
/** Tasks of a paused, finished or archived project rest with it, unchanged. */
export const isResting = (task: Task, projects: Record<string, Project>) => {
  const project = task.projectId ? projects[task.projectId] : undefined;
  return !!project && project.status !== "active" && project.status !== "proposed";
};

/** Steps that count: pieces belong to the step they came from, and zero-minute marks are old notes of partial progress. */
export const mainSteps = (steps: Microaction[]) => steps.filter((step) => step.minutes > 0 && !(step.pieceOf && steps.some((other) => other.id === step.pieceOf)));
/** How much of a step is done. Each finished piece covers half of what is left, so asking for a smaller one never takes anything away. */
export function stepValue(step: Microaction, steps: Microaction[]): number {
  if (step.doneAt) return 1;
  const pieces = steps.filter((other) => other.pieceOf === step.id && other.doneAt).length;
  return Math.max(step.half ? 0.5 : 0, 1 - 0.5 ** pieces);
}

export interface Progress { done: number; total: number; percent: number }
/** Null when a percentage would be invented: fewer than two steps, or versions that are alternatives. */
export function taskProgress(task: Task): Progress | null {
  const steps = mainSteps(task.microactions);
  if (steps.length < 2 || steps.some((step) => step.level)) return null;
  const value = steps.reduce((sum, step) => sum + stepValue(step, task.microactions), 0);
  return { done: steps.filter((step) => step.doneAt).length, total: steps.length, percent: Math.floor((value / steps.length) * 100 + 1e-9) };
}
export const progressText = ({ done, total, percent }: Progress, noun: "pasos" | "tareas" = "pasos") => `${done} de ${total} ${total === 1 ? noun.slice(0, -1) : noun}, ${percent} %`;
export const allStepsDone = (task: Task) => { const steps = mainSteps(task.microactions); return steps.length > 1 && !steps.some((step) => step.level) && steps.every((step) => step.doneAt); };
export const levelReached = (task: Task) => (["full", "mid", "min"] as const).find((level) => task.microactions.some((step) => step.level === level && step.doneAt)) ?? null;

function fraction(task: Task): number {
  if (task.status === "done") return 1;
  const level = levelReached(task);
  if (level) return { min: 1 / 3, mid: 2 / 3, full: 1 }[level];
  return (taskProgress(task)?.percent ?? 0) / 100;
}
export const tasksOf = (snapshot: Pick<Snapshot, "tasks">, projectId: string) => Object.values(snapshot.tasks).filter((task) => task.projectId === projectId);
/** Each task weighs its estimated time, within limits so none dominates. */
export function projectProgress(tasks: Task[]): Progress | null {
  const counted = tasks.filter((task) => task.status !== "archived");
  if (!counted.length) return null;
  const weight = (task: Task) => Math.min(240, Math.max(5, task.estimateMin));
  const total = counted.reduce((sum, task) => sum + weight(task), 0);
  const value = counted.reduce((sum, task) => sum + weight(task) * fraction(task), 0);
  return { done: counted.filter((task) => task.status === "done").length, total: counted.length, percent: Math.floor((value / total) * 100 + 1e-9) };
}
