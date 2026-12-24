import { dayOf, daysBetween, hourOf } from "./dates";
import { SCORING } from "./scoring-config";
import { currentStep } from "./steps";
import type { ActivityEvent, Energy, Task } from "./types";

export type Factor = "deadline" | "priority" | "energy" | "short" | "difficulty" | "progress" | "preference";
export interface Candidate {
  task: Task;
  score: number;
  factors: Record<Factor, number>;
  reason: string;
}

export function isAvailable(task: Task, tasks: Record<string, Task>, now: Date): boolean {
  if (task.status !== "open" || task.time) return false;
  if (task.postponedUntil && new Date(task.postponedUntil) > now) return false;
  if (task.dependsOn?.confirmed && tasks[task.dependsOn.taskId]?.status === "open") return false;
  return true;
}

const dayPart = (instant: Date) => { const hour = hourOf(instant); return hour < 6 ? 3 : hour < 14 ? 0 : hour < 20 ? 1 : 2; };

/** Share of real completions at this time of day that belong to the task's category. */
function preference(task: Task, events: ActivityEvent[], now: Date): number {
  const similar = events.filter((event) => !event.example && (event.type === "task_done" || event.type === "micro_done") && dayPart(new Date(event.createdAt)) === dayPart(now));
  if (similar.length < SCORING.preferenceMinEvents) return 0;
  return (similar.filter((event) => event.category === task.category).length / similar.length) * SCORING.preferenceMax;
}

export function scoreTask(task: Task, energy: Energy, events: ActivityEvent[], now: Date): Candidate {
  const left = task.deadline && task.deadlineConfirmed ? daysBetween(dayOf(now), task.deadline) : null;
  const step = currentStep(task);
  const factors: Candidate["factors"] = {
    deadline: left === null ? 0 : SCORING.deadline.find((rule) => left <= rule.withinDays)?.points ?? 0,
    priority: SCORING.priority[task.priority],
    energy: SCORING.energyFit[energy][task.energy],
    short: step.minutes <= SCORING.shortStepMinutes ? SCORING.shortStep[energy] * (1 - step.minutes / (SCORING.shortStepMinutes + 5)) : 0,
    difficulty: -(task.startDifficulty - 1) * SCORING.startDifficulty[energy],
    progress: task.microactions.some((micro) => micro.doneAt) ? SCORING.inProgress : 0,
    preference: preference(task, events, now),
  };
  const score = Object.values(factors).reduce((sum, value) => sum + value, 0);
  const reason = explain(factors, left, energy);
  const gentle = energy === "low" && task.energy === "low" && !reason.includes("poca energía");
  return { task, score, factors, reason: gentle ? `${reason} Además, pide poca energía.` : reason };
}

/** One sentence built from the factor that weighed the most, so the reason is always the real one. */
function explain(factors: Candidate["factors"], left: number | null, energy: Energy): string {
  const [top] = (Object.entries(factors) as [Factor, number][]).sort((a, b) => b[1] - a[1]);
  switch (top![1] > 0 ? top![0] : null) {
    case "deadline":
      if (left! < 0) return "Tenía fecha y sigue abierto: darle un empujón hoy te va a dar aire.";
      if (left === 0) return "Es para hoy, y con el primer paso ya está en marcha.";
      if (left === 1) return "Es para mañana. Si empiezas hoy, llegas con calma.";
      return `Quedan ${left} días. Empezar ahora te quita prisa después.`;
    case "priority": return "Es de lo que más te importa ahora mismo.";
    case "energy":
      return energy === "low" ? "Pide poca energía, que es justo lo que hay ahora."
        : energy === "high" ? "Pide concentración, y ahora tienes energía para dársela."
        : "Encaja bien con la energía que tienes ahora.";
    case "short": return "El primer paso es muy corto, así que cuesta poco empezar.";
    case "progress": return "Ya lo tienes empezado, y seguir cuesta menos que arrancar.";
    case "preference": return "A esta hora sueles avanzar con cosas parecidas.";
    default: return "Es una buena opción para empezar sin complicarte.";
  }
}

/** Every available task, best first. Ties go to the oldest one so results are stable. */
export function rankTasks(input: { tasks: Record<string, Task>; events: ActivityEvent[]; energy: Energy; now: Date; skipped?: ReadonlySet<string> }): Candidate[] {
  return Object.values(input.tasks)
    .filter((task) => isAvailable(task, input.tasks, input.now) && !input.skipped?.has(task.id))
    .map((task) => scoreTask(task, input.energy, input.events, input.now))
    .sort((a, b) => b.score - a.score || a.task.createdAt.localeCompare(b.task.createdAt) || a.task.id.localeCompare(b.task.id));
}
