import type { DataStore } from "@/data/store";
import type { Tools } from "@/domain/actions";
import type { ChangeEntry, Changes } from "@/domain/changes";
import type { Obstacle, Situation } from "@/domain/next-move";
import type { Pattern } from "@/domain/patterns";
import type { DraftItem, Energy, EventType, ItemType, Microaction, OpenTasks, Option, Preferences, Project, ProjectStatus, Repeat, Snapshot, Stored, Task, Tone } from "@/domain/types";

export type Delay = "later" | "tomorrow" | "week";
export type Decision = "keep" | "later" | "smaller" | "drop" | `date:${string}`;
/** In a series: move just this occurrence, or this one and the rest. */
export type Scope = "one" | "all";
export interface When { day: string; start: string | null; minutes: number }
export interface NewTask { title: string; deadline?: string | null; plan?: { day: string; start: string | null } | null; appointment?: boolean; projectId?: string | null; inbox?: boolean }
export interface Toast { id: string; text: string; undo: string | null }
export type Outcome = { ok: true } | { ok: false; message: string; canGoOffline?: boolean };

export interface AppState {
  status: "loading" | "ready" | "failed";
  mode: "ai" | "demo";
  snapshot: Snapshot;
  log: ChangeEntry[];
  toast: Toast | null;
  thinking: boolean;
  /** Session only: nothing here is stored. */
  skipped: ReadonlySet<string>;
  rejections: number;
  situation: Situation;
  sessionTone: Tone | null;
  rescueOffered: boolean;
  returning: boolean;
  start(): Promise<void>;
  notify(text: string, undo?: string | null): void;
  dismissToast(): void;
  undo(id: string): void;
  // Conversation
  send(text: string, offline?: boolean): Promise<Outcome>;
  cancel(): void;
  /** Runs an option. Returns a path when the option leads to another page. */
  choose(messageId: string, option: Option, fromSuggestion?: boolean): Promise<string | null>;
  answerConfirm(messageId: string, accept: boolean, date?: string): void;
  updateReview(messageId: string, items: DraftItem[]): void;
  saveReview(messageId: string): void;
  dismissReview(messageId: string): void;
  discuss(taskId: string, about: "obstacle" | "plan"): void;
  deleteHistory(): void;
  // Preferences and memory
  setEnergy(energy: Energy): void;
  setTone(tone: Tone): void;
  setDetectPatterns(on: boolean): void;
  acceptPattern(pattern: Pattern): void;
  editMemory(key: string, value: string | number): void;
  forget(key: string): void;
  // Next move and tasks
  skip(taskId: string): void;
  clearSkipped(): void;
  answerObstacle(obstacle: Obstacle): void;
  makeSmaller(taskId: string): Promise<void>;
  split(taskId: string): Promise<void>;
  editSteps(taskId: string, steps: Microaction[], summary: string): void;
  shortenStep(taskId: string, stepId: string): void;
  begin(taskId: string): void;
  completeStep(taskId: string, minutes: number | null): void;
  enoughForToday(taskId: string, minutes: number | null): void;
  finish(taskId: string): void;
  postpone(taskId: string, delay: Delay): void;
  archive(taskId: string): void;
  restore(taskId: string): void;
  editTask(taskId: string, patch: Partial<Task>, summary: string): void;
  rename(itemId: string, title: string): void;
  reclassify(itemId: string, type: ItemType): void;
  removeItem(itemId: string): void;
  acceptProject(projectId: string): void;
  /** Creates a task by hand. Returns its id, or null without a title. */
  addTask(fields: NewTask): string | null;
  setStatus(taskId: string, status: "inbox" | "todo" | "doing"): void;
  toggleStep(taskId: string, stepId: string): void;
  toggleHalf(taskId: string, stepId: string): void;
  stepToTask(taskId: string, stepId: string): void;
  postponeUntil(taskId: string, day: string | null): void;
  addDependency(taskId: string, onId: string): void;
  removeDependency(taskId: string, onId: string): void;
  /** Only for something already archived. It cannot be undone. */
  deleteForever(itemId: string): void;
  // Calendar
  schedule(taskId: string, when: When, blockId?: string | null, scope?: Scope): void;
  splitBlock(blockId: string, second: { day: string; start: string | null }): void;
  unschedule(blockId: string): void;
  setAppointment(taskId: string, appointment: boolean): void;
  setRepeat(taskId: string, repeat: Repeat | null): void;
  skipOccurrence(taskId: string): void;
  setHours(patch: { dayStart?: string; dayEnd?: string }): void;
  // Projects
  addProject(name: string): string | null;
  editProject(projectId: string, patch: Partial<Project>, summary: string): void;
  changeProject(projectId: string, status: ProjectStatus, open?: OpenTasks): void;
  // Data
  exportCopy(): string;
  importCopy(text: string): Promise<boolean>;
  // Hard days and returns
  applyRescue(decisions: Record<string, Decision>): void;
  endReturn(): void;
  deleteExamples(): void;
}

export type SetState = (patch: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => void;
export interface Meta { summary: string; why: string; actor?: ChangeEntry["actor"]; log?: boolean; toast?: string; id?: string }
/** What every part of the state shares. All writes go through `commit`. */
export interface Core {
  set: SetState;
  get(): AppState;
  uid(): string;
  store(): DataStore;
  tools(): Tools;
  base(example?: boolean): Stored;
  commit(changes: Changes, meta: Meta): string;
  persist(changes: Changes, entries?: ChangeEntry[]): void;
  event(type: EventType, task: Task | null, minutes?: number | null): Changes["events"];
  withTask(id: string, action: (task: Task) => void): void;
  newTask(title: string, over?: Partial<Task>): Task;
  savePreferences(patch: Partial<Preferences>, events?: Changes["events"]): void;
}
/** A change that is saved but is not worth a line in the log. */
export const SILENT: Meta = { summary: "", why: "", log: false };
