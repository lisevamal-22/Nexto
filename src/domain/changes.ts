import { withRelations } from "./relations";
import type { CollectionName, Collections, Snapshot, Stored } from "./types";

/** `null` deletes the record. */
export type Changes = { [K in CollectionName]?: Record<string, Collections[K] | null> };

/** One entry of the change log: what changed, why, and how to take it back. */
export interface ChangeEntry {
  id: string;
  at: string;
  actor: "assistant" | "user";
  summary: string;
  why: string;
  before: Changes;
  undone: boolean;
}

type Loose = Record<string, Record<string, Stored | null>>;

export function mergeChanges(...all: Changes[]): Changes {
  const merged: Loose = {};
  for (const changes of all) each(changes, (name, id, value) => { (merged[name] ??= {})[id] = value; });
  return merged as Changes;
}

function each(changes: Changes, fn: (name: CollectionName, id: string, value: Stored | null) => void) {
  for (const [name, records] of Object.entries(changes as Loose)) {
    for (const [id, value] of Object.entries(records ?? {})) fn(name as CollectionName, id, value);
  }
}

/** The snapshot as it would look with these changes, without versions or log. */
export function overlay(snapshot: Snapshot, changes: Changes): Snapshot {
  const next = { ...snapshot } as unknown as Record<string, Record<string, Stored>>;
  for (const [name, records] of Object.entries(changes as Loose)) next[name] = patched(next[name] ?? {}, records ?? {});
  return next as unknown as Snapshot;
}
type Records = Record<string, Stored>;
/** Years of records are long to copy, and one gesture looks at the same result several times: the last copy is kept. */
const lastCopy = new WeakMap<Records, { patch: Record<string, Stored | null>; copy: Records }>();
/** Which records changed from one collection to the next, for whoever keeps an index of the previous one. Only one step back, so nothing old stays in memory. */
export const cameFrom = new WeakMap<object, { base: object; ids: string[] }>();
function patched(base: Records, patch: Record<string, Stored | null>): Records {
  const known = lastCopy.get(base), ids = Object.keys(patch);
  if (known && Object.keys(known.patch).length === ids.length && ids.every((id) => id in known.patch && known.patch[id] === patch[id])) return known.copy;
  const copy = { ...base };
  for (const id of ids) { const value = patch[id]; if (value) copy[id] = value; else delete copy[id]; }
  lastCopy.set(base, { patch: { ...patch }, copy });
  cameFrom.delete(base); cameFrom.set(copy, { base, ids });
  return copy;
}

/** The mark of the change that wrote each record, given from the start so the same records are not copied twice. */
export function stamped(changes: Changes, rev: string): Changes {
  return Object.fromEntries(Object.entries(changes as Loose).map(([name, records]) => [name, Object.fromEntries(Object.entries(records ?? {}).map(([id, value]) => [id, value && { ...value, rev }]))])) as Changes;
}
export function applyChanges(
  snapshot: Snapshot,
  changes: Changes,
  meta: { id: string; at: string; actor: ChangeEntry["actor"]; summary: string; why: string },
): { snapshot: Snapshot; written: Changes; entry: ChangeEntry } {
  const before: Loose = {};
  const written: Loose = {};
  each(changes, (name, id, value) => {
    (before[name] ??= {})[id] = (snapshot[name][id] as Stored | undefined) ?? null;
    (written[name] ??= {})[id] = value && (value.rev === meta.id ? value : { ...value, rev: meta.id });
  });
  return {
    snapshot: overlay(snapshot, written as Changes),
    written: written as Changes,
    entry: { ...meta, before: before as Changes, undone: false },
  };
}

/** A change can be undone while nothing newer has touched the same records. */
export function canUndo(snapshot: Snapshot, entry: ChangeEntry): boolean {
  if (entry.undone) return false;
  let ok = true;
  each(entry.before, (name, id, previous) => {
    const current = snapshot[name][id] as Stored | undefined;
    if (current ? current.rev !== entry.id : previous === null) ok = false;
    // Taking back a creation must not leave anything pointing to it.
    if (previous !== null || !ok) return;
    const covered = (collection: CollectionName, other: string) => !!entry.before[collection] && other in entry.before[collection];
    if (name === "tasks") {
      if (Object.values(snapshot.blocks).some((block) => block.taskId === id && !covered("blocks", block.id))) ok = false;
      if (Object.values(snapshot.tasks).some((task) => task.dependsOn.some((link) => link.taskId === id) && !covered("tasks", task.id))) ok = false;
    }
    if (name === "habits") {
      if (Object.values(snapshot.habitLogs).some((log) => log.habitId === id && !covered("habitLogs", log.id))) ok = false;
      if (Object.values(snapshot.blocks).some((block) => block.habitId === id && !covered("blocks", block.id))) ok = false;
      if (Object.values(snapshot.routines).some((routine) => routine.habitIds.includes(id) && !covered("routines", routine.id))) ok = false;
    }
    if (name === "routines" && Object.values(snapshot.routineLogs).some((log) => log.routineId === id && !covered("routineLogs", log.id))) ok = false;
    if (name === "projects" && Object.values(snapshot.tasks).some((task) => task.projectId === id && !covered("tasks", task.id))) ok = false;
  });
  return ok;
}

export function undoChange(snapshot: Snapshot, entry: ChangeEntry): { snapshot: Snapshot; written: Changes; entry: ChangeEntry } | null {
  if (!canUndo(snapshot, entry)) return null;
  const written = withRelations(snapshot, entry.before, entry.at);
  return { snapshot: overlay(snapshot, written), written, entry: { ...entry, undone: true } };
}
