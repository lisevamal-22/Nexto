import { nextAppointment, planOf, type Plan } from "./calendar";
import { dayOf, daysBetween } from "./dates";
import { affinityAt, dayPartOf } from "./patterns";
import { isOpen, isResting } from "./progress";
import { SCORING } from "./scoring-config";
import { currentStep } from "./steps";
import type { ActivityEvent, DayPart, Energy, Project, ScheduledBlock, Task } from "./types";

export type Factor = "deadline" | "priority" | "energy" | "short" | "difficulty" | "progress" | "preference" | "rhythm" | "obstacle" | "plan" | "gap";
export interface Candidate {
  kind: "task";
  id: string;
  task: Task;
  score: number;
  factors: Record<Factor, number>;
  reason: string;
}

type Tasks = Record<string, Task>;
export const isPostponed = (task: Task, now: Date) => !!task.postponedUntil && new Date(task.postponedUntil) > now;
export const waitsFor = (task: Task, tasks: Tasks) => task.dependsOn.filter((link) => link.confirmed && tasks[link.taskId] && isOpen(tasks[link.taskId]!)).map((link) => tasks[link.taskId]!);
export function isAvailable(task: Task, tasks: Tasks, now: Date, projects: Record<string, Project> = {}): boolean {
  return isOpen(task) && !task.appointment && !isPostponed(task, now) && !isResting(task, projects) && !waitsFor(task, tasks).length;
}

export type Obstacle = "time" | "motivation" | "clarity";
/** What is true only right now. Kept for the session, never stored. */
export interface Situation {
  obstacle?: Obstacle | null;
  /** The task the user has just worked on. */
  lastTaskId?: string | null;
  /** Patterns the user asked to forget. */
  ignored?: ReadonlySet<string>;
  bestDayPart?: DayPart | null;
  /** Next appointment today. */
  appointment?: { title: string; start: string; inMinutes: number } | null;
}

/** Small push for the kind of task that usually moves forward at this time of day. */
function preference(task: Task, events: ActivityEvent[], now: Date, ignored?: ReadonlySet<string>): number {
  const affinity = affinityAt(events, now);
  return affinity && affinity.category === task.category && !ignored?.has(affinity.key) ? affinity.share * SCORING.preferenceMax : 0;
}
function obstacleFit(task: Task, minutes: number, obstacle: Obstacle | null | undefined): number {
  const { obstacle: weight } = SCORING;
  if (obstacle === "time") return minutes <= 5 ? weight : minutes <= 10 ? weight / 2 : 0;
  if (obstacle === "motivation") return (task.startDifficulty === 1 ? weight / 2 : 0) + (task.energy === "low" ? weight / 2 : 0);
  if (obstacle === "clarity") return task.microactions.some((micro) => !micro.doneAt) ? (task.microactions.length > 1 ? weight : weight / 2) : 0;
  return 0;
}

/** A suggested priority counts half as much as one the user chose. */
function priorityPoints(task: Task): number {
  const { none } = SCORING.priority;
  if (task.priority === null) return none;
  const chosen = SCORING.priority[task.priority];
  return task.prioritySource === "assistant" ? (chosen + none) / 2 : chosen;
}

export function scoreTask(task: Task, energy: Energy, events: ActivityEvent[], now: Date, situation: Situation = {}, plan: Plan = null): Candidate {
  const left = task.deadline && task.deadlineConfirmed ? daysBetween(dayOf(now), task.deadline) : null;
  const step = currentStep(task);
  const factors: Candidate["factors"] = {
    deadline: left === null ? 0 : SCORING.deadline.find((rule) => left <= rule.withinDays)?.points ?? 0,
    priority: priorityPoints(task),
    energy: SCORING.energyFit[energy][task.energy],
    short: step.minutes <= SCORING.shortStepMinutes ? SCORING.shortStep[energy] * (1 - step.minutes / (SCORING.shortStepMinutes + 5)) : 0,
    difficulty: -(task.startDifficulty - 1) * SCORING.startDifficulty[energy],
    progress: task.microactions.some((micro) => micro.doneAt) ? SCORING.inProgress + (situation.lastTaskId === task.id ? SCORING.justWorkedOn : 0) : 0,
    preference: preference(task, events, now, situation.ignored),
    rhythm: situation.bestDayPart === dayPartOf(now) && energy !== "low" && (task.energy === "high" || task.priority === 3) ? SCORING.preferenceMax : 0,
    obstacle: obstacleFit(task, step.minutes, situation.obstacle),
    plan: plan === "now" ? SCORING.plan.now : plan === "today" ? SCORING.plan.today : 0,
    gap: !situation.appointment ? 0 : step.minutes > situation.appointment.inMinutes ? SCORING.gap.tooLong : situation.appointment.inMinutes <= SCORING.gap.shortMinutes ? SCORING.gap.fits : 0,
  };
  const score = Object.values(factors).reduce((sum, value) => sum + value, 0);
  const reason = explain(factors, left, energy, situation.obstacle, plan, situation.appointment);
  const gentle = energy === "low" && task.energy === "low" && !reason.includes("poca energía");
  return { kind: "task", id: task.id, task, score, factors, reason: gentle ? `${reason} Además, pide poca energía.` : reason };
}

/** One sentence built from the factor that weighed the most, so the reason is always the real one. */
function explain(factors: Candidate["factors"], left: number | null, energy: Energy, obstacle?: Obstacle | null, plan?: Plan, appointment?: Situation["appointment"]): string {
  // The user has just told us what is in the way: that is the reason they expect to hear.
  if (obstacle && factors.obstacle > 0) return { time: "Cabe en un rato corto, que es lo que tienes.", motivation: "Pide pocas ganas para arrancar.", clarity: "Aquí el primer paso está claro." }[obstacle];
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
    case "plan": return plan === "now" ? "Es el rato que le habías guardado." : "Lo habías dejado para hoy.";
    case "gap": return `Te da tiempo antes de «${appointment!.title}», a las ${appointment!.start}.`;
    case "progress": return "Ya lo tienes empezado, y seguir cuesta menos que arrancar.";
    case "rhythm": return "A esta hora te suele cundir más, y esto lo agradece.";
    case "preference": return "A esta hora sueles avanzar con cosas parecidas.";
    default: return "Es una buena opción para empezar sin complicarte.";
  }
}

export interface RankInput {
  tasks: Tasks;
  events: ActivityEvent[];
  energy: Energy;
  now: Date;
  skipped?: ReadonlySet<string>;
  situation?: Situation;
  projects?: Record<string, Project>;
  blocks?: Record<string, ScheduledBlock>;
  /** Also what is planned for a later day. Only when the user asks for more options. */
  includeLater?: boolean;
}
/** Every available task, best first. Ties go to the oldest one so results are stable. */
export function rankTasks(input: RankInput): Candidate[] {
  const { tasks, projects = {}, blocks = {}, now } = input;
  const byTask = new Map<string, ScheduledBlock[]>();
  for (const block of Object.values(blocks)) if (block.taskId) byTask.set(block.taskId, [...(byTask.get(block.taskId) ?? []), block]);
  const situation = { ...input.situation, appointment: nextAppointment({ tasks, blocks }, now) };
  return Object.values(tasks).flatMap((task) => {
    if (!isAvailable(task, tasks, now, projects) || input.skipped?.has(task.id)) return [];
    const plan = planOf(task, byTask.get(task.id) ?? [], now);
    if (plan === "later" && !input.includeLater) return [];
    return [scoreTask(task, input.energy, input.events, now, situation, plan)];
  }).sort((a, b) => b.score - a.score || a.task.createdAt.localeCompare(b.task.createdAt) || a.task.id.localeCompare(b.task.id));
}

const urgency = (task: Task, now: Date) => {
  const left = task.deadline && task.deadlineConfirmed ? daysBetween(dayOf(now), task.deadline) : null;
  return (left === null ? 0 : SCORING.deadline.find((rule) => left <= rule.withinDays)?.points ?? 0) + priorityPoints(task);
};
/** What is worth reviewing on a hard day: the most pressing first, seven at most. */
export function worthReviewing(tasks: Tasks, now: Date, projects: Record<string, Project> = {}, limit = 7): Task[] {
  return Object.values(tasks).filter((task) => isAvailable(task, tasks, now, projects)).sort((a, b) => urgency(b, now) - urgency(a, now) || a.createdAt.localeCompare(b.createdAt)).slice(0, limit);
}
/** Open tasks whose deadline has gone by, oldest first. */
export function datePassed(tasks: Tasks, now: Date, projects: Record<string, Project> = {}): Task[] {
  const today = dayOf(now);
  return Object.values(tasks).filter((task) => isOpen(task) && !isPostponed(task, now) && !isResting(task, projects) && task.deadlineConfirmed && !!task.deadline && task.deadline < today).sort((a, b) => a.deadline!.localeCompare(b.deadline!));
}
