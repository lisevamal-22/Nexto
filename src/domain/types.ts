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
  /** Set when the step is one of the effort versions of a task. */
  level?: EffortLevel | null;
}
export type EffortLevel = "min" | "mid" | "full";
export type DayPart = "morning" | "afternoon" | "evening";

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
  /** At most one interactive block per reply. */
  block: Block | null;
  /** Blocks waiting for their turn, shown one by one. */
  queue: { text: string; block: Block }[];
  suggestions: Option[];
  /** The task this message was about, so "ya está" can be understood later. */
  taskId: string | null;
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
  /** Last calendar day the app was used. Only used to offer a gentle return. */
  lastActiveDay: string | null;
  detectPatterns: boolean;
}

/** Something the user said or accepted, or a pattern they rejected (`dismissed`). The id is the key. */
export interface Memory extends Stored {
  status: "accepted" | "dismissed";
  source: "said" | "pattern";
  value: string | number | null;
}

/** An item understood from a message and not saved yet. */
export interface DraftItem {
  id: string;
  type: ItemType;
  title: string;
  category: Category;
  priority: Level;
  deadline: string | null;
  /** The date was deduced, not said. */
  dateGuessed: boolean;
  time: string | null;
  estimateMin: number;
  energy: Energy;
  startDifficulty: Level;
  firstStep: { title: string; minutes: number } | null;
  projectId: string | null;
  projectSteps: string[];
  /** Another draft that might have to go first. Active only if the user says so. */
  dependsOn: string | null;
  dependencyConfirmed: boolean;
  /** A saved task that looks like this one. */
  sameAs: string | null;
  useExisting: boolean;
  /** Also move the date of the existing task. Off unless the user asks. */
  applyDate: boolean;
}

export type StepDraft = { title: string; minutes: number; level: EffortLevel | null };

/** The closed list of things the assistant can propose. Code decides what happens with each one. */
export type Action =
  | { type: "create"; drafts: DraftItem[]; reviewed: boolean; done?: boolean }
  | { type: "complete"; taskId: string }
  | { type: "progress"; taskId: string }
  | { type: "steps"; taskId: string; steps: StepDraft[] }
  | { type: "postpone"; taskId: string; date: string }
  | { type: "deadline"; taskId: string; date: string | null }
  | { type: "archive"; taskId: string }
  | { type: "merge"; taskId: string; duplicateId: string }
  | { type: "depend"; taskId: string; onId: string }
  | { type: "remember"; key: string; value: string | number };

export const TASK_INTENTS = ["complete", "progress", "still_open", "obstacle", "change_date", "remove_date", "archive", "decompose", "merge", "depend"] as const;
export type TaskIntent = (typeof TASK_INTENTS)[number];

export type Effect =
  | { do: "intent"; intent: TaskIntent; taskId: string; date: string | null }
  | { do: "act"; action: Action; reply: string; next?: boolean }
  | { do: "next"; reply?: string }
  | { do: "smaller" | "decompose"; taskId: string }
  | { do: "tone"; tone: Tone }
  | { do: "go"; href: string }
  | { do: "reply"; text: string };
export interface Option { label: string; effect: Effect }

export type Block =
  | { type: "review"; items: DraftItem[]; status: "open" | "done" | "dismissed" }
  /** `rev` is the version the user is looking at. If the task changes meanwhile, we ask again. */
  | { type: "confirm"; action: Action; rev: string; status: "open" | "done" | "dismissed" }
  | { type: "choice"; options: Option[]; status: "open" | "done"; chosen: string | null }
  | { type: "steps"; taskId: string; status: "open" }
  | { type: "next"; taskId: string | null; status: "open" };

export interface Collections {
  tasks: Task;
  projects: Project;
  notes: Note;
  messages: Message;
  events: ActivityEvent;
  preferences: Preferences;
  memories: Memory;
}
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = ["tasks", "projects", "notes", "messages", "events", "preferences", "memories"];
export type Snapshot = { [K in CollectionName]: Record<string, Collections[K]> };

export type ItemType = "task" | "project" | "intention" | "concern" | "info";

export function emptySnapshot(): Snapshot {
  return { tasks: {}, projects: {}, notes: {}, messages: {}, events: {}, preferences: {}, memories: {} };
}
