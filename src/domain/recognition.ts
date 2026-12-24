import type { Reward, RewardReason, Snapshot } from "./types";

/** One small system for the whole app. Points are never spent, lost or taken away for not doing something. */
export const REWARDS = {
  start: 2,
  step: 5,
  half: 3,
  task: 10,
  project: 25,
  habit: 10,
  partial: 5,
  routine: 15,
  /** For the first real action after a break. */
  return: 5,
  /** Days without any record before coming back is worth a word. */
  returnAfter: 7,
  /** Steps of one task that give points. The rest still count as progress. */
  stepsPerTask: 6,
  /** Milestones are recognized, not paid. */
  times: [10, 25, 50, 100],
  weeks: [4, 12, 26],
} as const;

/** How far the room has grown. The names describe a place, never a person. */
export const LEVELS = [
  { name: "Primeros pasos", from: 0 },
  { name: "Con curiosidad", from: 60 },
  { name: "En movimiento", from: 150 },
  { name: "A tu ritmo", from: 280 },
  { name: "Echando raíces", from: 560 },
  { name: "A tus anchas", from: 900 },
  { name: "Como en casa", from: 1400 },
  { name: "Aguas profundas", from: 2100 },
] as const;
export const levelFor = (points: number) => LEVELS.findLastIndex((level) => points >= level.from) + 1;
export const levelId = (level: number) => `level:${level}`;
export const achievementId = (id: string) => `logro:${id}`;

type Rewards = Snapshot["rewards"];
export interface Totals { points: number; bySource: Partial<Record<RewardReason, number>>; own: Reward[] }
const totals = new WeakMap<Rewards, Totals>();
/** Added up once per version of the data, so screens can ask as often as they like. */
export function totalsOf(rewards: Rewards): Totals {
  let known = totals.get(rewards);
  if (!known) {
    known = { points: 0, bySource: {}, own: [] };
    for (const reward of Object.values(rewards)) {
      if (reward.example) continue;
      known.own.push(reward);
      known.points += reward.points;
      if (reward.points) known.bySource[reward.reason] = (known.bySource[reward.reason] ?? 0) + reward.points;
    }
    totals.set(rewards, known);
  }
  return known;
}
export const pointsOf = (rewards: Rewards) => totalsOf(rewards).points;

export interface Level { level: number; name: string; points: number; /** How much of the way to the next one, from 0 to 1. Null in the last one. */ progress: number | null }
/** A level already reached stays, even if the thresholds change later. */
export function levelOf(rewards: Rewards): Level {
  const points = pointsOf(rewards);
  let level = levelFor(points);
  while (level < LEVELS.length && rewards[levelId(level + 1)]) level++;
  const here = LEVELS[level - 1]!, next = LEVELS[level];
  return { level, name: here.name, points, progress: next ? Math.min(1, Math.max(0, (points - here.from) / (next.from - here.from))) : null };
}

/** Points by day, source, category or project. "Análisis" will read from here too. */
export function tally(rewards: Rewards, by: "day" | "reason" | "category" | "projectId", since: string | null = null): Map<string | null, number> {
  const sums = new Map<string | null, number>();
  for (const reward of totalsOf(rewards).own) {
    if (!reward.points || (since && reward.day < since)) continue;
    const key = reward[by] ?? null;
    sums.set(key, (sums.get(key) ?? 0) + reward.points);
  }
  return sums;
}
