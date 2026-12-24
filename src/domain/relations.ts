import { mergeChanges, overlay, type Changes } from "./changes";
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

/** Completes a set of changes so nothing points to a record that is gone and no dependency runs in circles. */
export function withRelations(snapshot: Snapshot, changes: Changes): Changes {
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
    for (const block of Object.values(after.blocks)) if (gone.has(block.taskId)) (extra.blocks ??= {})[block.id] = null;
    for (const event of Object.values(after.events)) if (event.taskId && gone.has(event.taskId)) (extra.events ??= {})[event.id] = { ...event, taskId: null };
  }
  for (const [id, block] of Object.entries(changes.blocks ?? {})) if (block && !after.tasks[block.taskId]) (extra.blocks ??= {})[id] = null;
  return mergeChanges(changes, extra);
}
