import { isOpen } from "@/domain/progress";
import { looksDuplicate } from "@/domain/text";
import type { Situation } from "@/domain/next-move";
import { COLLECTIONS, type ItemType, type Note, type Preferences, type Project, type Snapshot, type Task } from "@/domain/types";
import type { AppState } from "./types";

export const PREFERENCES = "me";
export const DEFAULT_PREFERENCES: Preferences = { id: PREFERENCES, rev: "", createdAt: "", example: false, tone: "adaptive", energy: "medium", seeded: false, lastActiveDay: null, detectPatterns: true, dayStart: "09:00", dayEnd: "21:00", habitsInCalendar: true, reminders: true, systemNotices: false, noticeNames: false, pastCounted: false, points: true, celebrations: true, sound: false, motion: "all", petHome: true, petDone: true, petReturn: true, period: null, aiComments: false };
/** Older data lacks the newest fields, so the defaults fill them in. */
export const preferencesOf = (snapshot: Snapshot): Preferences => {
  const stored = snapshot.preferences[PREFERENCES];
  return stored ? (cache.get(stored) ?? remember(stored)) : DEFAULT_PREFERENCES;
};
const cache = new WeakMap<Preferences, Preferences>();
function remember(stored: Preferences) { const full = { ...DEFAULT_PREFERENCES, ...stored }; cache.set(stored, full); return full; }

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

/** Everything the engine needs besides tasks: what is true now and what the user lets it use. */
export function situationOf(state: Pick<AppState, "snapshot" | "situation">): Situation {
  const memories = Object.values(state.snapshot.memories);
  const daypart = state.snapshot.memories.daypart;
  return { ...state.situation, ignored: new Set(memories.filter((memory) => memory.status === "dismissed").map((memory) => memory.id)), bestDayPart: daypart?.status === "accepted" ? (daypart.value as Situation["bestDayPart"]) : null };
}

export function duplicateOf(snapshot: Snapshot, task: Task): Task | null {
  return Object.values(snapshot.tasks).find((other) => other.id !== task.id && isOpen(other) && !other.example && (other.createdAt < task.createdAt || (other.createdAt === task.createdAt && other.id < task.id)) && looksDuplicate(other.title, task.title)) ?? null;
}
export const hasExamples = (snapshot: Snapshot) => COLLECTIONS.some((name) => Object.values(snapshot[name]).some((record) => record.example));
