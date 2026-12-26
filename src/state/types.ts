import type { Asked, ReportKind } from "@/data/account";
import type { DataStore, Failure } from "@/data/store";
import type { Account } from "./account";
import type { Tools } from "@/domain/actions";
import type { ChangeEntry, Changes } from "@/domain/changes";
import type { Moment } from "@/domain/companion";
import type { ForNow } from "@/domain/for-now";
import type { Obstacle, Situation } from "@/domain/next-move";
import type { Pattern } from "@/domain/patterns";
import type { Insight } from "@/domain/analytics/insights";
import type { DayPart, DraftItem, Energy, EventType, Habit, HabitInput, HabitPlan, HabitRule, ItemType, Measure, Microaction, Notice, OpenTasks, Option, Place, Preferences, Project, ProjectStatus, Repeat, Routine, Snapshot, Stored, Task, TaskReminder, Tone, Versions } from "@/domain/types";

export type Delay = "later" | "tomorrow" | "week";
export type Decision = "keep" | "later" | "smaller" | "drop" | `date:${string}`;
/** In a series: move just this occurrence, or this one and the rest. */
export type Scope = "one" | "all";
export interface When { day: string; start: string | null; minutes: number }
export interface NewTask { title: string; deadline?: string | null; plan?: { day: string; start: string | null } | null; appointment?: boolean; projectId?: string | null; inbox?: boolean }
export interface Toast { id: string; text: string; undo: string | null; /** Settings go back by value, so they can always be undone. */ revert?: Partial<Preferences> }
/** Something worth a small panel. Several at once are only one, and it waits while the user is busy. */
export interface News { id: string; /** The change that brought it, while it can still be undone. */ undo: string | null; text: string; project: boolean; level: number | null; achievements: string[] }
export type Outcome = { ok: true } | { ok: false; message: string; canGoOffline?: boolean };

export interface AppState {
  status: "loading" | "ready" | "failed";
  /** Why the data could not be opened. */
  failure: Failure | null;
  mode: "ai" | "demo";
  /** This installation asks for a code to use the AI, and whether it is still to be written here. */
  aiCode: "none" | "missing" | "given" | "account";
  account: Account;
  snapshot: Snapshot;
  log: ChangeEntry[];
  toast: Toast | null;
  /** What could not be saved. It stays on the screen until it is saved or given up. */
  unsaved: { text: string } | null;
  news: News | null;
  /** What has just happened, for the axolotl. It lasts a few seconds. */
  moment: { what: Moment; id: string } | null;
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
  /** Null when the code is right. If not, what to say. */
  openAi(code: string): Promise<string | null>;
  closeAi(): Promise<void>;
  /** `sent`: there is an e-mail on its way. */
  enterAccount(asked: Extract<Asked, { do: "enter" | "create" | "forgot" }>): Promise<{ problem?: string; /** This browser holds the data of somebody else. */ other?: boolean; sent?: boolean; entered?: boolean }>;
  openAccountLink(kind: "signup" | "recovery" | "invite", token: string): Promise<{ problem?: string; /** A password has to be chosen now. */ choose?: boolean }>;
  /** Null when it is done, as in the ones below. `old` is not needed right after opening a link. */
  changePassword(password: string, old?: string): Promise<string | null>;
  /** It takes the data away from this browser too: the next person to come in must not find it. */
  leaveAccount(): Promise<void>;
  deleteAccount(password: string): Promise<string | null>;
  syncNow(): Promise<void>;
  report(kind: ReportKind, text: string, details: Record<string, string>): Promise<string | null>;
  /** Resolves once nothing is left to be written here. */
  settledSaving(): Promise<unknown>;
  retrySaving(): void;
  giveUpSaving(): void;
  /** Everything as it is stored, even if it cannot be opened. */
  rawCopy(): Promise<string>;
  dismissToast(): void;
  dismissNews(): void;
  react(what: Moment): void;
  greet(): void;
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
  /** The only way to change a setting. Says "Guardado" and lets it be undone. */
  configure(patch: Partial<Preferences>, said?: string): void;
  /** Without a message: for what the page itself already shows. */
  settle(patch: Partial<Preferences>): void;
  /** Changes the zone from now on, and shows the coming appointments once. */
  setZone(zone: string): void;
  zoneChanged: boolean;
  closeZoneReview(): void;
  /** Stops using something known, or uses it again. */
  useMemory(key: string, on: boolean): void;
  /** What is true for a few days. Null takes it away. */
  setForNow(value: ForNow | null, until?: string): void;
  forgetAll(): void;
  // Notices
  /** Stores those nobody has given yet and returns them. */
  giveNotices(notices: Notice[]): Promise<Notice[]>;
  readNotices(ids: string[]): void;
  readAllNotices(): void;
  removeNotice(id: string): void;
  deleteNotices(): void;
  snoozeNotices(ids: string[], at: string): void;
  setReminder(taskId: string, at: TaskReminder | null): void;
  /** Deletes every record of this browser and starts again. */
  deleteEverything(): Promise<void>;
  acceptPattern(pattern: Pattern): void;
  editMemory(key: string, value: string | number): void;
  forget(key: string): void;
  /** Keeps an observation as it is today, or stops showing it. */
  keepInsight(insight: Insight): void;
  dismissInsight(insight: Insight): void;
  /** Forgets a kept one, or lets a dismissed one come back. */
  dropInsight(id: string): void;
  setAnalysis(patch: Partial<Pick<Preferences, "period">>): void;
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
  /** Same length, another moment. For a task or for a habit. */
  moveBlock(blockId: string, when: { day: string; start: string | null }): void;
  unschedule(blockId: string): void;
  setAppointment(taskId: string, appointment: boolean): void;
  setRepeat(taskId: string, repeat: Repeat | null): void;
  skipOccurrence(taskId: string): void;
  // Habits and routines
  /** Returns the id of the new habit, or of the one that already has that name. */
  addHabit(fields: { name: string; rule: HabitRule; measure?: Measure | null; time?: string | null; routineId?: string | null }): string | null;
  /** `day` is today unless it says another one, never a later one. */
  logHabit(habitId: string, input: HabitInput, day?: string): void;
  countForYesterday(habitId: string): void;
  editHabit(habitId: string, patch: Partial<Habit>, summary: string): void;
  /** Frequency or quantity, from today on. */
  setHabitPlan(habitId: string, patch: Partial<Omit<HabitPlan, "from">>): void;
  setVersions(habitId: string, versions: Versions | null): void;
  suggestVersions(habitId: string): Promise<Versions | null>;
  pauseHabit(habitId: string, until: string | null): void;
  resumeHabit(habitId: string): void;
  archiveHabit(habitId: string): void;
  restoreHabit(habitId: string): void;
  reserveHabit(habitId: string, when: When, blockId?: string | null): void;
  taskToHabit(taskId: string): string | null;
  addRoutine(fields: { name: string; part?: DayPart | null; days?: number[] }): string | null;
  editRoutine(routineId: string, patch: Partial<Routine>, summary: string, toast?: string): void;
  setRoutineHabits(routineId: string, habitIds: string[], summary: string): void;
  addRoutineStep(routineId: string, step: { id: string } | { name: string }): void;
  setRoutineDays(routineId: string, days: number[], alsoHabits: boolean): void;
  /** `seen`: the screen already says how far it went. */
  finishRoutine(routineId: string, day?: string, seen?: boolean): void;
  decorate(place: Place, item: string | null): void;
  seenItems(ids: string[]): void;
  // Projects
  addProject(name: string): string | null;
  editProject(projectId: string, patch: Partial<Project>, summary: string): void;
  changeProject(projectId: string, status: ProjectStatus, open?: OpenTasks): void;
  // Data
  exportCopy(): string;
  importCopy(text: string): Promise<boolean>;
  // Hard days and returns
  /** `resting`: habits that take a break, all in the same change. */
  applyRescue(decisions: Record<string, Decision>, resting?: string[]): void;
  endReturn(): void;
  deleteExamples(): void;
}

export type SetState = (patch: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => void;
export interface Meta { summary: string; why: string; actor?: ChangeEntry["actor"]; log?: boolean; toast?: string; id?: string; /** What the axolotl reacts to. */ moment?: Moment }
/** What every part of the state shares. All writes go through `commit`. */
export interface Core {
  set: SetState;
  get(): AppState;
  uid(): string;
  store(): DataStore;
  tools(): Tools;
  base(example?: boolean): Stored;
  commit(changes: Changes, meta: Meta): string;
  /** `before`: the data the changes start from. The promise says whether they were saved. */
  persist(changes: Changes, entries: ChangeEntry[] | undefined, before: Snapshot): Promise<boolean>;
  /** Runs once what has just been written is really saved, and never if it could not be. */
  whenSaved(then: () => void): void;
  /** Reads again what is stored and puts right the links that no longer lead anywhere. */
  reload(): Promise<void>;
  /** Asks again whether the AI can be used. */
  readDoor(): Promise<void>;
  onSaved(then: () => void): void;
  event(type: EventType, task: Task | null, minutes?: number | null, stepId?: string): Changes["events"];
  withTask(id: string, action: (task: Task) => void): void;
  newTask(title: string, over?: Partial<Task>): Task;
  savePreferences(patch: Partial<Preferences>, events?: Changes["events"]): void;
}
/** A change that is saved but is not worth a line in the log. */
export const SILENT: Meta = { summary: "", why: "", log: false };
