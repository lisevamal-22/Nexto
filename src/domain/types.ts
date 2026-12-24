/** Every stored record carries `rev`: the id of the change that last wrote it. */
export interface Stored {
  id: string;
  rev: string;
  createdAt: string;
  /** Example data is labelled in the interface and never used for insights. */
  example: boolean;
}

export type Energy = "low" | "medium" | "high";
export type Level = 1 | 2 | 3;
export type Tone = "supportive" | "direct" | "adaptive";
export const CATEGORIES = ["Casa", "Trabajo", "Salud", "Gestiones", "Estudio", "Personal"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Microaction {
  id: string;
  title: string;
  minutes: number;
  doneAt: string | null;
}

export interface Task extends Stored {
  title: string;
  description: string;
  category: Category;
  projectId: string | null;
  priority: Level;
  /** Calendar date (yyyy-mm-dd). Only counts as real when `deadlineConfirmed`. */
  deadline: string | null;
  deadlineConfirmed: boolean;
  /** HH:mm. A task with a time is an appointment: shown in the day, not recommended. */
  time: string | null;
  estimateMin: number;
  /** Measured with the timer only; null when never measured. */
  actualMin: number | null;
  energy: Energy;
  startDifficulty: Level;
  status: "open" | "done" | "archived";
  /** ISO instant until which the task stays out of the recommendations. */
  postponedUntil: string | null;
  microactions: Microaction[];
  dependsOn: { taskId: string; confirmed: boolean } | null;
  completedAt: string | null;
}

export interface Project extends Stored {
  name: string;
  status: "proposed" | "active";
  firstSteps: string[];
}

export interface Note extends Stored {
  kind: "intention" | "concern" | "info";
  text: string;
  /** One concrete first step, only for intentions. */
  firstStep: string | null;
}

export interface Message extends Stored {
  role: "user" | "assistant";
  text: string;
  /** Ids of the tasks, notes and projects this reply created. */
  itemIds: string[];
  source: "user" | "demo" | "ai" | "safety";
  changeId: string | null;
}

export type EventType = "captured" | "started" | "micro_done" | "partial" | "task_done" | "postponed" | "archived" | "energy";
export interface ActivityEvent extends Stored {
  type: EventType;
  taskId: string | null;
  category: Category | null;
  energy: Energy;
  minutes: number | null;
}

export interface Preferences extends Stored {
  tone: Tone;
  energy: Energy;
  seeded: boolean;
}

export interface Collections {
  tasks: Task;
  projects: Project;
  notes: Note;
  messages: Message;
  events: ActivityEvent;
  preferences: Preferences;
}
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = ["tasks", "projects", "notes", "messages", "events", "preferences"];
export type Snapshot = { [K in CollectionName]: Record<string, Collections[K]> };

export type ItemType = "task" | "project" | "intention" | "concern" | "info";

export function emptySnapshot(): Snapshot {
  return { tasks: {}, projects: {}, notes: {}, messages: {}, events: {}, preferences: {} };
}
