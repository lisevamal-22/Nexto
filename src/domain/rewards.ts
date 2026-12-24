import { overlay, type Changes } from "./changes";
import { mondayOf } from "./dates";
import { historyOf, logId, logOn, routineDay } from "./habits";
import type { Habit, Reward, Snapshot } from "./types";

/** One small system for the whole app. Points are never spent, lost or taken away for not doing something. */
export const REWARDS = {
  habit: 10,
  partial: 5,
  routine: 15,
  /** Milestones are recognized, not paid. */
  times: [10, 25, 50, 100],
  weeks: [4, 12, 26],
  /** Days without any record before coming back is worth a word. */
  returnAfter: 7,
} as const;

const same = (a: Reward | undefined, b: Reward | null) => (a?.points ?? null) === (b?.points ?? null) && !!a === !!b;

/**
 * The rewards that follow from the records written in `changes`. Marking, correcting and undoing all pass through here,
 * so they always agree with what was done, in whatever order it happens.
 */
export function settleRewards(before: Snapshot, changes: Changes): Changes["rewards"] {
  const touched = Object.entries(changes.habitLogs ?? {}), routinesTouched = Object.values(changes.routineLogs ?? {});
  if (!touched.length && !routinesTouched.length) return undefined;
  const after = overlay(before, changes);
  const result: NonNullable<Changes["rewards"]> = {};
  const settle = (id: string, wanted: Reward | null) => { if (!same(after.rewards[id], wanted)) result[id] = wanted; };
  const build = (id: string, source: Pick<Habit, "id" | "example">, at: string, day: string, rest: Pick<Reward, "reason" | "points" | "amount">): Reward => ({ id, rev: "", createdAt: at, example: source.example, sourceId: source.id, day, ...rest });

  const days = new Set<string>(), habits = new Map<string, string>();
  for (const [id, log] of touched) {
    const record = log ?? before.habitLogs[id];
    const habit = record && after.habits[record.habitId];
    if (!record || !habit) continue;
    days.add(record.day);
    const at = log?.entries.at(-1)?.at ?? record.createdAt;
    habits.set(habit.id, at);
    const points = log?.imported ? 0 : log?.state === "done" ? REWARDS.habit : log?.state === "partial" ? REWARDS.partial : 0;
    settle(`habit:${id}`, points ? build(`habit:${id}`, habit, at, record.day, { reason: "habit", points, amount: null }) : null);
  }
  for (const [habitId, at] of habits) {
    const habit = after.habits[habitId]!, history = historyOf(after.habitLogs, habitId);
    const counts = { times: history.filter((log) => log.state === "done").length, weeks: new Set(history.filter((log) => log.state !== "skipped").map((log) => mondayOf(log.day))).size };
    for (const reason of ["times", "weeks"] as const) for (const amount of REWARDS[reason]) {
      const id = `${reason}:${habitId}:${amount}`;
      settle(id, counts[reason] >= amount ? after.rewards[id] ?? build(id, habit, at, history.at(-1)!.day, { reason, points: 0, amount }) : null);
    }
  }
  const affected = new Set(routinesTouched.flatMap((log) => (log ? [log.id] : [])));
  for (const day of days) for (const routine of Object.values(after.routines)) if (after.routineLogs[logId(routine.id, day)]?.habitIds.some((id) => habits.has(id))) affected.add(logId(routine.id, day));
  for (const id of affected) {
    const log = after.routineLogs[id], routine = log && after.routines[log.routineId];
    if (!log || !routine) continue;
    const { done, total, habits: all } = routineDay(routine, after, log.day);
    const complete = total > 0 && done === total && all.length > 1;
    const rewardId = `routine:${id}`;
    if (complete) settle(rewardId, after.rewards[rewardId] ?? build(rewardId, routine, new Date(Math.max(...log.habitIds.map((habit) => Date.parse(logOn(after.habitLogs, habit, log.day)?.entries.at(-1)?.at ?? log.createdAt)))).toISOString(), log.day, { reason: "routine", points: REWARDS.routine, amount: null }));
    // Only a corrected record takes it back. Adding a habit to a finished routine does not.
    else if (days.has(log.day)) settle(rewardId, null);
  }
  return result;
}

export const pointsOf = (rewards: Record<string, Reward>) => Object.values(rewards).reduce((sum, reward) => sum + (reward.example ? 0 : reward.points), 0);
/** What a set of changes has just earned, in a few words. */
export function earned(before: Snapshot, changes: Changes): { points: number; full: boolean; milestone: Reward | null } {
  const fresh = Object.entries(changes.rewards ?? {});
  return {
    points: fresh.reduce((sum, [id, reward]) => sum + (reward?.points ?? 0) - (before.rewards[id]?.points ?? 0), 0),
    full: fresh.some(([, reward]) => reward?.reason === "routine"),
    milestone: fresh.map(([, reward]) => reward).filter((reward): reward is Reward => !!reward && reward.points === 0).at(-1) ?? null,
  };
}
export function rewardText(reward: Reward, snapshot: Pick<Snapshot, "habits" | "routines">): string {
  const habit = reward.sourceId ? snapshot.habits[reward.sourceId]?.name : null, routine = reward.sourceId ? snapshot.routines[reward.sourceId]?.name : null;
  const name = habit ?? routine;
  switch (reward.reason) {
    case "habit": return name ?? "Un hábito que ya no tienes";
    case "routine": return `Rutina completa${name ? `: ${name}` : ""}`;
    case "times": return `${reward.amount} veces${name ? `: ${name}` : ""}`;
    case "weeks": return `${reward.amount} semanas con avances${name ? `: ${name}` : ""}`;
    case "return": return "Volver también cuenta";
  }
}
