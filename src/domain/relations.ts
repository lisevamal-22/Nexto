import { mergeChanges, overlay, type Changes } from "./changes";
import { settleRewards } from "./rewards";
import type { Dependency, Snapshot, Task } from "./types";

/** Whether making `taskId` wait for `onId` would close a circle, however long. */
export function wouldLoop(tasks: Record<string, Task>, taskId: string, onId: string): boolean {
  const seen = new Set<string>();
  const queue = [onId];
  while (queue.length) {
    const id = queue.pop()!;
    if (id === taskId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const { taskId: next } of tasks[id]?.dependsOn ?? []) queue.push(next);
  }
  return false;
}

const gone = (records: Record<string, unknown> | undefined) => new Set(Object.keys(records ?? {}).filter((id) => records![id] === null));
/** Habits, their records, routines and what they earned. Rewards outlive what they were for. */
function habitRelations(after: Snapshot, changes: Changes): Changes {
  const extra: Changes = {};
  const habits = gone(changes.habits), routines = gone(changes.routines);
  const known = (ids: string[]) => [...new Set(ids)].filter((id) => after.habits[id]);
  if (habits.size) {
    for (const log of Object.values(after.habitLogs)) if (habits.has(log.habitId)) (extra.habitLogs ??= {})[log.id] = null;
    for (const block of Object.values(after.blocks)) if (block.habitId && habits.has(block.habitId)) (extra.blocks ??= {})[block.id] = null;
    for (const log of Object.values(after.routineLogs)) if (log.habitIds.some((id) => habits.has(id))) (extra.routineLogs ??= {})[log.id] = { ...log, habitIds: known(log.habitIds), due: known(log.due) };
  }
  for (const routine of habits.size ? Object.values(after.routines) : Object.keys(changes.routines ?? {}).flatMap((id) => after.routines[id] ?? [])) { const habitIds = known(routine.habitIds); if (habitIds.length !== routine.habitIds.length) (extra.routines ??= {})[routine.id] = { ...routine, habitIds }; }
  if (routines.size) for (const log of Object.values(after.routineLogs)) if (routines.has(log.routineId)) (extra.routineLogs ??= {})[log.id] = null;
  if (habits.size || routines.size) for (const reward of Object.values(after.rewards)) if (reward.sourceId && (habits.has(reward.sourceId) || routines.has(reward.sourceId))) (extra.rewards ??= {})[reward.id] = { ...reward, sourceId: null };
  for (const [id, log] of Object.entries(changes.habitLogs ?? {})) if (log && !after.habits[log.habitId]) (extra.habitLogs ??= {})[id] = null;
  for (const [id, log] of Object.entries(changes.routineLogs ?? {})) if (log && !after.routines[log.routineId]) (extra.routineLogs ??= {})[id] = null;
  return extra;
}

/** Undoing the first record of a routine takes its day away. While others of that day remain, the day stays. */
function keepRoutineDays(snapshot: Snapshot, changes: Changes): Changes {
  const lost = Object.entries(changes.routineLogs ?? {}).flatMap(([id, log]) => (log === null && snapshot.routineLogs[id] ? [snapshot.routineLogs[id]] : []));
  if (!lost.length) return changes;
  const after = overlay(snapshot, changes);
  const kept = lost.filter((log) => after.routines[log.routineId] && log.habitIds.some((id) => after.habitLogs[`${id}@${log.day}`]));
  return kept.length ? mergeChanges(changes, { routineLogs: Object.fromEntries(kept.map((log) => [log.id, { ...log, closed: false }])) }) : changes;
}

/** Completes a set of changes so nothing points to a record that is gone and no dependency runs in circles. */
export function withRelations(snapshot: Snapshot, given: Changes): Changes {
  const changes = keepRoutineDays(snapshot, given);
  const after = overlay(snapshot, changes);
  const extra: Changes = {};
  const goneTasks = Object.keys(changes.tasks ?? {}).filter((id) => changes.tasks![id] === null);
  const goneProjects = Object.keys(changes.projects ?? {}).filter((id) => changes.projects![id] === null);
  // Only what changed can be wrong, unless something was deleted.
  const suspects = goneTasks.length || goneProjects.length ? Object.values(after.tasks) : Object.keys(changes.tasks ?? {}).flatMap((id) => after.tasks[id] ?? []);
  const working = { ...after.tasks };
  for (const task of suspects) {
    const projectId = task.projectId && after.projects[task.projectId] ? task.projectId : null;
    const dependsOn: Dependency[] = [];
    working[task.id] = { ...task, dependsOn };
    for (const link of task.dependsOn) if (after.tasks[link.taskId] && !dependsOn.some((other) => other.taskId === link.taskId) && !wouldLoop(working, task.id, link.taskId)) dependsOn.push(link);
    if (projectId !== task.projectId || dependsOn.length !== task.dependsOn.length) (extra.tasks ??= {})[task.id] = { ...task, projectId, dependsOn };
  }
  if (goneTasks.length) {
    const gone = new Set(goneTasks);
    for (const block of Object.values(after.blocks)) if (block.taskId && gone.has(block.taskId)) (extra.blocks ??= {})[block.id] = null;
    for (const event of Object.values(after.events)) if (event.taskId && gone.has(event.taskId)) (extra.events ??= {})[event.id] = { ...event, taskId: null };
  }
  for (const [id, block] of Object.entries(changes.blocks ?? {})) if (block && !(block.habitId ? after.habits[block.habitId] : block.taskId && after.tasks[block.taskId])) (extra.blocks ??= {})[id] = null;
  const complete = mergeChanges(changes, extra, habitRelations(after, changes));
  const rewards = settleRewards(snapshot, { ...complete, routineLogs: changes.routineLogs });
  return rewards ? mergeChanges(complete, { rewards }) : complete;
}
