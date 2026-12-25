import { toMinutes, dayOf, timeOf, daysBetween } from "./dates";
import { habitsToday, isMoment, isTreatment, logOn, planAt, routineDay } from "./habits";
import { energyFor, type Candidate, type Situation } from "./next-move";
import { affinityAt } from "./patterns";
import { SCORING } from "./scoring-config";
import type { ActivityEvent, EffortLevel, Energy, Habit, Routine, Snapshot } from "./types";

/** A habit as a possible next step, alone or as the next one of a routine. */
export interface HabitMove {
  kind: "habit";
  /** What gets skipped with "Otra sugerencia": the routine when it comes from one. */
  id: string;
  habit: Habit;
  routine: Routine | null;
  title: string;
  /** The version it is offered in, if it has them and there is little energy. */
  level: EffortLevel | null;
  score: number;
  reason: string;
}
export type Move = Candidate | HabitMove;
interface Input { snapshot: Pick<Snapshot, "habits" | "habitLogs" | "routines" | "routineLogs" | "blocks">; events: ActivityEvent[]; energy: Energy; now: Date; skipped?: ReadonlySet<string>; situation?: Situation }

/** Habits that suit this moment. Never one already done, skipped, paused or not due. */
export function rankHabits({ snapshot, events, energy: declared, now, skipped, situation = {} }: Input): HabitMove[] {
  const energy = energyFor(declared, situation.taste), weight = SCORING.energyWeight[situation.taste?.energyWeight ?? "normal"];
  const today = dayOf(now), minute = toMinutes(timeOf(now)), { habit: weights } = SCORING;
  const { routines, open } = habitsToday(snapshot, now);
  const affinity = affinityAt(events, now);
  const tired = energy === "low" || situation.obstacle === "motivation" || situation.obstacle === "time";
  const move = (habit: Habit, routine: Routine | null): HabitMove => {
    const small = tired && !!habit.versions && !isTreatment(habit.name);
    const slot = Object.values(snapshot.blocks).find((block) => block.habitId === habit.id && block.day === today);
    const inSlot = !!slot?.start && minute >= toMinutes(slot.start) - 15 && minute < toMinutes(slot.start) + slot.minutes;
    const near = !!habit.time && Math.abs(minute - toMinutes(habit.time)) <= 60;
    const half = logOn(snapshot.habitLogs, habit.id, today)?.state === "partial";
    const score = weights.base + SCORING.energyFit[energy][small ? "low" : habit.effort] * weight + (small ? weights.smallVersion : 0) + (routine ? weights.routineMoment : 0) + (near ? weights.preferredTime : 0)
      + (inSlot ? SCORING.plan.now : slot ? SCORING.plan.today : 0) + (half ? SCORING.inProgress : 0)
      + (affinity && affinity.category === habit.category && !situation.ignored?.has(affinity.key) ? affinity.share * SCORING.preferenceMax : 0);
    const { kind } = planAt(habit, today).rule;
    const reason = inSlot ? "Es el rato que le habías guardado."
      : routine ? `Es el momento de «${routine.name}».`
      : small ? "En su versión mínima pide muy poco, y cuenta igual."
      : slot ? "Lo habías dejado para hoy."
      : near ? "Es la hora a la que te venía bien."
      : half ? "Ya lo empezaste. Puedes seguir o dejarlo así."
      : kind === "flexible" ? "Es buen momento para esto, sin prisa."
      : kind === "weekly" ? "Esta semana vale cualquier día. Hoy también."
      : "Hoy es buen día para esto.";
    return { kind: "habit", id: routine?.id ?? habit.id, habit, routine, title: small ? habit.versions!.min : habit.name, level: small ? "min" : null, score, reason };
  };
  return [
    ...routines.filter((routine) => isMoment(routine, now)).flatMap((routine) => { const day = routineDay(routine, snapshot, today); return day.closed || !day.pending.length ? [] : [move(day.pending[0]!, routine)]; }),
    // A treatment is not something to be proposed: it has its reminder and its place in the list.
    ...open.filter((habit) => !isTreatment(habit.name)).map((habit) => move(habit, null)),
  ].filter((item) => !skipped?.has(item.id)).sort((a, b) => b.score - a.score || a.habit.createdAt.localeCompare(b.habit.createdAt));
}

/** Tasks and habits in one list. A close date always goes before any habit. */
export function mergeMoves(tasks: Candidate[], habits: HabitMove[], now: Date, deadlines = true): Move[] {
  const today = dayOf(now);
  const urgent = !deadlines ? [] : tasks.filter(({ task }) => task.deadline && task.deadlineConfirmed && daysBetween(today, task.deadline) <= SCORING.habit.urgentDays);
  const ceiling = Math.min(Infinity, ...urgent.map((candidate) => candidate.score));
  const place = (move: Move) => (move.kind === "habit" ? Math.min(move.score, ceiling - 0.01) : move.score);
  return [...tasks, ...habits].sort((a, b) => place(b) - place(a) || a.id.localeCompare(b.id));
}
