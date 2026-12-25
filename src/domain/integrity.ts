import type { Changes } from "./changes";
import { withRelations, wouldLoop } from "./relations";
import { COLLECTIONS, type CollectionName, type Snapshot, type Task } from "./types";

export interface Problem { rule: "key" | "project" | "waits" | "loop" | "finished" | "block" | "record" | "routine" | "points" | "activity" | "notice"; collection: CollectionName; id: string }

/** Everything that must always be true between records, checked from the data alone. Empty means all is well. */
export function checkIntegrity(snapshot: Snapshot): Problem[] {
  const found: Problem[] = [];
  const { tasks, projects, habits, routines } = snapshot;
  const bad = (rule: Problem["rule"], collection: CollectionName, id: string) => { found.push({ rule, collection, id }); };
  for (const name of COLLECTIONS) for (const [id, record] of Object.entries(snapshot[name])) if (record.id !== id) bad("key", name, id);
  for (const task of Object.values(tasks)) {
    if (task.projectId && !projects[task.projectId]) bad("project", "tasks", task.id);
    if (task.dependsOn.some((link) => !tasks[link.taskId])) bad("waits", "tasks", task.id);
    if (task.dependsOn.some((link) => link.taskId === task.id || wouldLoop(tasks, task.id, link.taskId))) bad("loop", "tasks", task.id);
    if ((task.status === "done" && !task.completedAt) || (task.completedAt && task.status !== "done" && task.status !== "archived")) bad("finished", "tasks", task.id);
  }
  for (const block of Object.values(snapshot.blocks)) if (!(block.habitId ? habits[block.habitId] : block.taskId && tasks[block.taskId])) bad("block", "blocks", block.id);
  for (const log of Object.values(snapshot.habitLogs)) if (!habits[log.habitId] || log.id !== `${log.habitId}@${log.day}`) bad("record", "habitLogs", log.id);
  for (const routine of Object.values(routines)) if (routine.habitIds.some((id) => !habits[id])) bad("routine", "routines", routine.id);
  for (const log of Object.values(snapshot.routineLogs)) if (!routines[log.routineId] || log.id !== `${log.routineId}@${log.day}`) bad("record", "routineLogs", log.id);
  for (const reward of Object.values(snapshot.rewards)) if ((reward.reason === "habit" || reward.reason === "routine") && reward.sourceId && !habits[reward.sourceId] && !routines[reward.sourceId]) bad("points", "rewards", reward.id);
  for (const event of Object.values(snapshot.events)) if (event.taskId && !tasks[event.taskId]) bad("activity", "events", event.id);
  for (const notice of Object.values(snapshot.notices)) {
    const known = { task: tasks, habit: habits, routine: routines }[notice.of as "task" | "habit" | "routine"];
    if (known && notice.recordId && !known[notice.recordId]) bad("notice", "notices", notice.id);
  }
  return found;
}

/** The smallest changes that put things right. What a person wrote is never touched: only links to what is gone. */
export function repairs(snapshot: Snapshot, problems = checkIntegrity(snapshot)): Changes {
  const changes: Changes = {};
  // Added to the same object: there may be thousands.
  const put = (more: Changes) => { for (const [name, records] of Object.entries(more)) Object.assign(((changes as Record<string, object>)[name] ??= {}), records); };
  const task = (id: string): Task => changes.tasks?.[id] ?? snapshot.tasks[id]!;
  for (const { rule, collection, id } of problems) {
    if (rule === "key") continue;
    if (rule === "project" || rule === "waits" || rule === "loop") put({ tasks: { [id]: { ...task(id) } } });
    else if (rule === "finished") put({ tasks: { [id]: { ...task(id), completedAt: task(id).status === "done" ? task(id).createdAt : null } } });
    else if (rule === "block") put({ blocks: { [id]: null } });
    else if (rule === "record") {
      put({ [collection]: { [id]: null } });
      // With its habit there, what was done is true: only its key was wrong. Never deleted, unless that day already has its own.
      if (collection === "habitLogs") { const log = snapshot.habitLogs[id]!, key = `${log.habitId}@${log.day}`; if (snapshot.habits[log.habitId] && !snapshot.habitLogs[key]) put({ habitLogs: { [key]: { ...log, id: key } } }); }
      else { const log = snapshot.routineLogs[id]!, key = `${log.routineId}@${log.day}`; if (snapshot.routines[log.routineId] && !snapshot.routineLogs[key]) put({ routineLogs: { [key]: { ...log, id: key } } }); }
    }
    else if (rule === "routine") put({ routines: { [id]: { ...snapshot.routines[id]!, habitIds: snapshot.routines[id]!.habitIds.filter((habit) => snapshot.habits[habit]) } } });
    else if (rule === "points") put({ rewards: { [id]: { ...snapshot.rewards[id]!, sourceId: null } } });
    else if (rule === "activity") put({ events: { [id]: { ...snapshot.events[id]!, taskId: null } } });
    else if (rule === "notice") put({ notices: { [id]: { ...snapshot.notices[id]!, recordId: null, read: true, again: null } } });
  }
  // Tasks go through the same check as any other write, which drops what they should not point to.
  const complete = withRelations(snapshot, changes);
  // Putting data right is not an achievement.
  delete complete.rewards;
  return changes.rewards ? { ...complete, rewards: changes.rewards } : complete;
}
/** Records without the parts every screen needs. They stay on disk, apart, so one of them does not close the whole app. */
const NEEDS: Partial<Record<CollectionName, Record<string, "string" | "number" | "list">>> = {
  tasks: { title: "string", createdAt: "string", status: "string", estimateMin: "number", microactions: "list", dependsOn: "list", tags: "list" },
  projects: { name: "string", createdAt: "string", status: "string", firstSteps: "list" },
  blocks: { day: "string", minutes: "number" },
  notes: { text: "string", createdAt: "string" },
  messages: { text: "string", createdAt: "string", role: "string", itemIds: "list", queue: "list", suggestions: "list" },
  events: { type: "string", createdAt: "string" },
  habits: { name: "string", createdAt: "string", startDay: "string", plans: "list", pauses: "list" },
  habitLogs: { habitId: "string", day: "string", state: "string", entries: "list" },
  routines: { name: "string", days: "list", habitIds: "list" },
  routineLogs: { routineId: "string", day: "string", habitIds: "list", due: "list" },
  rewards: { points: "number", day: "string", createdAt: "string", reason: "string" },
  insights: { title: "string", text: "string", facts: "list" },
  notices: { text: "string", day: "string", time: "string" },
};
export function readable(collection: CollectionName, record: unknown): boolean {
  if (typeof record !== "object" || record === null) return false;
  return Object.entries(NEEDS[collection] ?? {}).every(([key, kind]) => {
    const value = (record as Record<string, unknown>)[key];
    return kind === "list" ? Array.isArray(value) : typeof value === kind;
  }) && (collection !== "habits" || (record as { plans: unknown[] }).plans.length > 0);
}
