import { ACHIEVEMENTS, achievementOf } from "./achievements";
import { overlay, type Changes } from "./changes";
import { addDays, dayOf, daysBetween, mondayOf } from "./dates";
import { historyOf, logId, logOn, routineDay } from "./habits";
import { achievementId, LEVELS, levelId, pointsOf, REWARDS } from "./recognition";
import type { ActivityEvent, Category, EventType, Habit, Reward, RewardReason, Snapshot, Task } from "./types";

export { pointsOf, REWARDS } from "./recognition";

const same = (a: Reward | undefined, b: Reward | null) => (a?.points ?? null) === (b?.points ?? null) && !!a === !!b;

type Settled = NonNullable<Changes["rewards"]>;
const TOUCHES = ["tasks", "events", "projects", "habitLogs", "routineLogs", "habits", "memories"] as const;
const PROGRESS = new Set<EventType>(["micro_done", "partial", "task_done"]);

/**
 * The rewards that follow from what is written in `changes`. Marking, correcting and undoing all pass through here,
 * so they always agree with what was done, in whatever order it happens.
 */
/**
 * `whole`: look at everything for each achievement, not only at what has just changed. Slow, for what was never counted.
 * `since`: when what is being undone happened. Anything recognized before it had nothing to do with it, and stays.
 */
export function settleRewards(before: Snapshot, changes: Changes, since = "", whole = false): Changes["rewards"] {
  if (!changes.rewards && !TOUCHES.some((name) => changes[name] && Object.keys(changes[name]).length)) return undefined;
  const after = overlay(before, changes);
  const result: Settled = { ...settleTasks(after, changes), ...settleHabits(before, after, changes) };
  const back = comingBack(before, changes);
  if (back && !after.rewards[back.id]) result[back.id] = back;
  else Object.assign(result, notBackAfterAll(after, result));
  recognize(before, after, changes, result, since, whole);
  // Taking something back never earns anything new: it only returns what there was.
  if (since) for (const [id, value] of Object.entries(result)) if (value && !before.rewards[id] && !changes.rewards?.[id]) delete result[id];
  return Object.keys(result).length ? result : undefined;
}

const reward = (id: string, reason: RewardReason, points: number, at: string, over: Partial<Reward> = {}): Reward => ({ id, rev: "", createdAt: at, example: false, reason, points, sourceId: null, day: dayOf(new Date(at)), amount: null, category: null, projectId: null, ...over });

/** Starting, steps, tasks and projects. Reopening, archiving or deleting never takes anything back; unticking a step does. */
function settleTasks(after: Snapshot, changes: Changes): Settled {
  const result: Settled = {};
  const partial = new Map<string, string>();
  for (const event of Object.values(changes.events ?? {})) {
    if (!event || event.example || !event.taskId) continue;
    if (event.type === "partial") partial.set(event.taskId, event.createdAt);
    const id = `start:${event.taskId}`, task = after.tasks[event.taskId];
    if (event.type === "started" && !after.rewards[id] && (!result[id] || event.createdAt < result[id]!.createdAt)) result[id] = reward(id, "start", REWARDS.start, event.createdAt, { sourceId: event.taskId, category: event.category, projectId: task?.projectId ?? null });
  }
  for (const id of Object.keys(changes.tasks ?? {})) {
    const task = after.tasks[id];
    if (!task || task.example) continue;
    const about = { sourceId: id, category: task.category, projectId: task.projectId };
    Object.assign(result, settleSteps(task, after.rewards, partial.get(id), about));
    // A finished task keeps `completedAt` when archived; reopening it clears the field but not the reward.
    if (task.completedAt && !after.rewards[`task:${id}`]) result[`task:${id}`] = reward(`task:${id}`, "task", REWARDS.task, task.completedAt, about);
  }
  for (const id of Object.keys(changes.projects ?? {})) {
    const project = after.projects[id];
    // Opening and closing an empty project is not finishing one.
    if (!project?.completedAt || project.example || after.rewards[`project:${id}`] || !Object.values(after.tasks).some((task) => task.projectId === id && !task.example && task.completedAt)) continue;
    result[`project:${id}`] = reward(`project:${id}`, "project", REWARDS.project, project.completedAt, { sourceId: id, category: project.category, projectId: id });
  }
  return result;
}
const stepReward = (stepId: string) => `step:${stepId}`;
function settleSteps(task: Task, rewards: Snapshot["rewards"], partialAt: string | undefined, about: Partial<Reward>): Settled {
  const result: Settled = {};
  const doneAt = new Map(task.microactions.map((step) => [step.id, step.doneAt]));
  const fresh: Task["microactions"] = [];
  for (const step of task.microactions) {
    const id = stepReward(step.id), known = rewards[id];
    const points = step.minutes <= 0 ? 0 : step.doneAt ? REWARDS.step : step.half ? REWARDS.half : 0;
    // Finishing a step also ticks its smaller pieces: they were not done one by one.
    if (points && !known) { if (!(step.pieceOf && step.doneAt && doneAt.get(step.pieceOf) === step.doneAt)) fresh.push(step); continue; }
    if (known && points !== known.points) result[id] = points ? { ...known, points } : null;
  }
  if (!fresh.length) return result;
  let room = REWARDS.stepsPerTask + Object.values(result).filter((value) => value === null).length;
  for (const id in rewards) if (rewards[id]!.reason === "step" && rewards[id]!.sourceId === task.id) room--;
  for (const step of fresh.sort((a, b) => (a.doneAt ?? "9").localeCompare(b.doneAt ?? "9")).slice(0, Math.max(0, room))) {
    result[stepReward(step.id)] = reward(stepReward(step.id), "step", step.doneAt ? REWARDS.step : REWARDS.half, step.doneAt ?? partialAt ?? task.completedAt ?? task.createdAt, about);
  }
  return result;
}

/** The first real action after some days. Said without counting them. */
function comingBack(before: Snapshot, changes: Changes): Reward | null {
  const isProgress = (event: ActivityEvent | null) => !!event && !event.example && PROGRESS.has(event.type);
  let first: { day: string; at: string } | null = null;
  const consider = (day: string, at: string) => { if (!first || day < first.day) first = { day, at }; };
  for (const [id, event] of Object.entries(changes.events ?? {})) if (isProgress(event) && !before.events[id]) consider(dayOf(new Date(event!.createdAt)), event!.createdAt);
  for (const [id, log] of Object.entries(changes.habitLogs ?? {})) if (log && !log.example && !log.imported && log.state !== "skipped" && !before.habitLogs[id]) consider(log.day, log.entries.at(-1)?.at ?? log.createdAt);
  const now = first as { day: string; at: string } | null;
  if (!now) return null;
  // Anything recent settles it, and there nearly always is.
  const lately = addDays(now.day, -REWARDS.returnAfter);
  let last = "", lastAt = "";
  for (const log of Object.values(before.habitLogs)) if (log.day > last && !log.example && log.state !== "skipped") { if (log.day >= lately) return null; last = log.day; }
  for (const event of Object.values(before.events)) if (event.createdAt > lastAt && isProgress(event)) lastAt = event.createdAt;
  if (lastAt) { const day = dayOf(new Date(lastAt)); if (day > last) last = day; }
  if (!last || daysBetween(last, now.day) <= REWARDS.returnAfter) return null;
  return reward(`return:${now.day}`, "return", REWARDS.return, now.at, { day: now.day });
}

/** When the only thing done that day turns out to be a mistake, so was coming back. */
function notBackAfterAll(after: Snapshot, result: Settled): Settled {
  const days = new Set(Object.entries(result).flatMap(([id, value]) => { const known = after.rewards[id]; return value === null && known && after.rewards[`return:${known.day}`] ? [known.day] : []; }));
  if (!days.size) return {};
  const settled = overlay(after, { rewards: result }).rewards;
  const alone = [...days].filter((day) => !Object.values(settled).some((other) => other.day === day && other.points > 0 && other.reason !== "return") && !Object.values(after.events).some((event) => event.type === "partial" && dayOf(new Date(event.createdAt)) === day));
  return Object.fromEntries(alone.map((day) => [`return:${day}`, null]));
}

/** Only the records that have just changed. A habit changes with its records. */
function recent(after: Snapshot, changes: Changes, result: Settled): Partial<Record<keyof Snapshot, Record<string, unknown>>> {
  const near: Partial<Record<keyof Snapshot, Record<string, unknown>>> = {};
  for (const [name, records] of Object.entries({ ...changes, rewards: { ...changes.rewards, ...result } }) as [keyof Snapshot, Record<string, unknown>][]) if (Object.keys(records ?? {}).length) near[name] = Object.fromEntries(Object.keys(records).flatMap((id) => { const now = name === "rewards" && id in result ? result[id] : after[name][id]; return now ? [[id, now]] : []; }));
  for (const log of Object.values(changes.habitLogs ?? {})) { const habit = log && after.habits[log.habitId]; if (habit) (near.habits ??= {})[habit.id] = habit; }
  return near;
}
const counted = (value: Reward | null | undefined) => (value && !value.example ? value.points : 0);
/** Levels and achievements. They arrive once, and only leave when what brought them is corrected. */
function recognize(before: Snapshot, after: Snapshot, changes: Changes, result: Settled, since: string, whole: boolean) {
  const given = { ...result };
  // Copying years of rewards is only worth it when someone has to go through them.
  let copy: Snapshot | null = null;
  const settled = () => (copy ??= Object.keys(given).length ? overlay(after, { rewards: given }) : after);
  const now = (id: string) => (id in given ? given[id] : after.rewards[id]);
  const corrected = [...Object.entries(changes.rewards ?? {}), ...Object.entries(result)].some(([id, value]) => value === null && before.rewards[id] && !before.rewards[id].example);
  const stamp = latest(changes);
  const today = dayOf(new Date(stamp));
  // Looking through years of records at every tap was what made it slow.
  const near = whole || corrected ? null : recent(after, changes, given);
  for (const { id, check, one, reads } of ACHIEVEMENTS) {
    const key = achievementId(id), held = now(key);
    if (held && !corrected) continue;
    if (near && reads && !reads.some((name) => near[name])) continue;
    const reached = (snapshot: Snapshot) => { const { done, total } = check(snapshot, today); return done >= total; };
    if (!held) { if (reached(near && one ? { ...after, ...Object.fromEntries(one.map((name) => [name, near[name] ?? {}])) } : settled())) result[key] = reward(key, "achievement", 0, stamp, { sourceId: id }); }
    else if (held.createdAt >= since && before.rewards[key] && !reached(settled()) && reached(before)) result[key] = null;
  }
  const points = corrected ? pointsOf(settled().rewards) : pointsOf(after.rewards) + Object.entries(given).reduce((sum, [id, value]) => sum + counted(value) - counted(after.rewards[id]), 0), earlier = corrected ? pointsOf(before.rewards) : 0;
  LEVELS.forEach(({ from }, index) => {
    const key = levelId(index + 1);
    if (index === 0) return;
    const held = now(key);
    if (!held) { if (points >= from) result[key] = reward(key, "level", 0, stamp, { amount: index + 1 }); }
    else if (held.createdAt >= since && points < from && earlier >= from) result[key] = null;
  });
}
/** When the change happened, taken from what it writes. */
function latest(changes: Changes): string {
  let at = "";
  const see = (value: string | null | undefined) => { if (value && value > at) at = value; };
  for (const event of Object.values(changes.events ?? {})) see(event?.createdAt);
  for (const log of Object.values(changes.habitLogs ?? {})) see(log?.entries.at(-1)?.at ?? log?.createdAt);
  for (const log of Object.values(changes.routineLogs ?? {})) see(log?.createdAt);
  for (const memory of Object.values(changes.memories ?? {})) see(memory?.createdAt);
  for (const task of Object.values(changes.tasks ?? {})) see(task?.completedAt);
  for (const project of Object.values(changes.projects ?? {})) see(project?.completedAt);
  return at || new Date().toISOString();
}

function settleHabits(before: Snapshot, after: Snapshot, changes: Changes): Settled {
  const touched = Object.entries(changes.habitLogs ?? {}), routinesTouched = Object.values(changes.routineLogs ?? {});
  const result: Settled = {};
  if (!touched.length && !routinesTouched.length) return result;
  const settle = (id: string, wanted: Reward | null) => { if (!same(after.rewards[id], wanted)) result[id] = wanted; };
  const build = (id: string, source: Pick<Habit, "id" | "example"> & { category?: Category }, at: string, day: string, rest: Pick<Reward, "reason" | "points" | "amount">): Reward => ({ id, rev: "", createdAt: at, example: source.example, sourceId: source.id, day, category: source.category ?? null, projectId: null, ...rest });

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

/**
 * Rewards for the steps, tasks and projects finished before there were points for them, with their own dates.
 * What that brings, levels and achievements, arrives now. Running it again adds nothing.
 */
export function rewardPast(snapshot: Snapshot, now: Date): Changes {
  const { tasks, projects } = snapshot;
  const events = Object.fromEntries(Object.entries(snapshot.events).filter(([, event]) => event.type === "partial"));
  const at = now.toISOString(), day = dayOf(now);
  const rewards = settleRewards(snapshot, { tasks, projects, events }, "", true);
  if (!rewards) return {};
  return { rewards: Object.fromEntries(Object.entries(rewards).map(([id, value]) => [id, value && (value.reason === "level" || value.reason === "achievement") ? { ...value, createdAt: at, day } : value])) };
}

export interface Won { points: number; full: boolean; project: boolean; milestone: Reward | null; level: number | null; achievements: string[] }
/** What a set of changes has just earned. */
export function earned(before: Snapshot, changes: Changes): Won {
  const won: Won = { points: 0, full: false, project: false, milestone: null, level: null, achievements: [] };
  for (const [id, now] of Object.entries(changes.rewards ?? {})) {
    if ((now ?? before.rewards[id])?.example) continue;
    won.points += (now?.points ?? 0) - (before.rewards[id]?.points ?? 0);
    if (!now || before.rewards[id]) continue;
    if (now.reason === "routine") won.full = true;
    else if (now.reason === "project") won.project = true;
    else if (now.reason === "level") won.level = Math.max(won.level ?? 0, now.amount ?? 0);
    else if (now.reason === "achievement" && now.sourceId) won.achievements.push(now.sourceId);
    else if (now.reason === "times" || now.reason === "weeks") won.milestone = now;
  }
  return won;
}
export function rewardText(reward: Reward, snapshot: Pick<Snapshot, "habits" | "routines" | "tasks" | "projects">): string {
  const id = reward.sourceId ?? "";
  const task = snapshot.tasks[id]?.title, project = snapshot.projects[id]?.name;
  const name = snapshot.habits[id]?.name ?? snapshot.routines[id]?.name;
  const of = (text: string, what: string | undefined) => (what ? `${text}: ${what}` : text);
  switch (reward.reason) {
    case "start": return of("Empezar", task);
    case "step": return of(reward.points < REWARDS.step ? "Un rato" : "Un paso", task);
    case "task": return task ?? "Una tarea que ya no tienes";
    case "project": return of("Proyecto terminado", project);
    case "habit": return name ?? "Un hábito que ya no tienes";
    case "routine": return of("Rutina completa", name);
    case "times": return of(`${reward.amount} veces`, name);
    case "weeks": return of(`${reward.amount} semanas con avances`, name);
    case "return": return "Volver también cuenta";
    case "level": return `Nivel ${reward.amount}: ${LEVELS[(reward.amount ?? 1) - 1]?.name ?? ""}`;
    case "achievement": return of("Logro", achievementOf(reward.sourceId)?.name);
  }
}
