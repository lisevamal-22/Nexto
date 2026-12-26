import { dayOf } from "@/domain/dates";
import { forNow, inUse } from "@/domain/for-now";
import { isOpen } from "@/domain/progress";
import { looksDuplicate } from "@/domain/text";
import { tasteOf, type Situation } from "@/domain/next-move";
import { preferencesOf } from "@/domain/preferences";
import { COLLECTIONS, type ItemType, type Note, type Project, type Snapshot, type Task } from "@/domain/types";
import type { AppState } from "./types";

export { DEFAULT_PREFERENCES, PREFERENCES, preferencesOf } from "@/domain/preferences";

export const conversationOf = (snapshot: Snapshot) => Object.values(snapshot.messages).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

export type Item = { type: "task"; record: Task } | { type: "project"; record: Project } | { type: Note["kind"]; record: Note };
export function findItem(snapshot: Snapshot, id: string): Item | null {
  if (snapshot.tasks[id]) return { type: "task", record: snapshot.tasks[id] };
  if (snapshot.projects[id]) return { type: "project", record: snapshot.projects[id] };
  const note = snapshot.notes[id];
  return note ? { type: note.kind, record: note } : null;
}
export const itemTitle = (item: Item) => (item.type === "task" ? item.record.title : item.type === "project" ? item.record.name : item.record.text);
export const collectionOf = (type: ItemType) => (type === "task" ? "tasks" : type === "project" ? "projects" : "notes");

/** Everything the engine needs besides tasks: what is true now, how the user likes it and what they let it use. */
export function situationOf(state: Pick<AppState, "snapshot" | "situation">, now = new Date()): Situation {
  const { snapshot, situation } = state, memories = Object.values(snapshot.memories), today = dayOf(now), days = forNow(snapshot, now);
  const daypart = snapshot.memories.daypart, last = situation.lastTaskId ? snapshot.tasks[situation.lastTaskId] : undefined;
  const taste = tasteOf(preferencesOf(snapshot), now, last?.projectId ?? null);
  return { ...situation, obstacle: situation.obstacle ?? (days === "busy" ? "time" : null), ignored: new Set(memories.filter((memory) => memory.status === "dismissed" || memory.off).map((memory) => memory.id)), bestDayPart: inUse(daypart, today) ? (daypart.value as Situation["bestDayPart"]) : null, taste: days === "tired" ? { ...taste, light: true } : taste };
}

export function duplicateOf(snapshot: Snapshot, task: Task): Task | null {
  return Object.values(snapshot.tasks).find((other) => other.id !== task.id && isOpen(other) && !other.example && (other.createdAt < task.createdAt || (other.createdAt === task.createdAt && other.id < task.id)) && looksDuplicate(other.title, task.title)) ?? null;
}
export const hasExamples = (snapshot: Snapshot) => COLLECTIONS.some((name) => Object.values(snapshot[name]).some((record) => record.example));
