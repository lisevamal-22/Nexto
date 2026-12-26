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
  /** "A medias": counts as half a step. */
  half?: boolean;
  /** A smaller piece of another step. It shares that step's weight, so progress never drops. */
  pieceOf?: string | null;
  /** Suggested by the app. It gives way when the user writes their own steps. */
  auto?: boolean;
  effort?: Energy | null;
  note?: string;
}
export type TaskStatus = "inbox" | "todo" | "doing" | "done" | "archived";
export type Source = "user" | "assistant";
/** How a task repeats. Only the fields of its kind count. */
export interface Repeat {
  kind: "weekdays" | "every" | "monthly";
  /** 0 = Sunday. For "weekdays". */
  days: number[];
  /** Days after it is really done. For "every". */
  every: number;
  /** Day of the month, or the last one when the month is shorter. For "monthly". */
  monthDay: number;
  /** Every so many weeks or months, for "weekdays" and "monthly". Without it, all of them. */
  each?: number;
}
export type EffortLevel = "min" | "mid" | "full";
export type DayPart = "morning" | "afternoon" | "evening";

export interface Task extends Stored {
  title: string;
  description: string;
  category: Category;
  projectId: string | null;
  tags: string[];
  notes: string;
  /** null: nobody has set it. */
  priority: Level | null;
  /** A priority set by the assistant is a suggestion until the user accepts it. */
  prioritySource: Source | null;
  /** When it must be done (yyyy-mm-dd). Only counts as real when `deadlineConfirmed`. When it will be done lives in `blocks`. */
  deadline: string | null;
  deadlineConfirmed: boolean;
  /** Happens at a fixed time: shown in the calendar, never recommended. */
  appointment: boolean;
  estimateMin: number;
  /** Who set the estimate. Tasks from before it was recorded have nothing here, which means nobody knows. */
  estimateBy?: Source;
  /** From the timer or corrected by hand; null when never measured. */
  actualMin: number | null;
  energy: Energy;
  startDifficulty: Level;
  status: TaskStatus;
  /** ISO instant until which the task stays out of the recommendations. */
  postponedUntil: string | null;
  microactions: Microaction[];
  dependsOn: Dependency[];
  repeat: Repeat | null;
  completedAt: string | null;
  /** When the user wants to be told, which has nothing to do with the deadline. */
  reminder?: TaskReminder | null;
}
/** `wait`: in quiet hours it waits. Without it, a time chosen by hand always works. */
export interface TaskReminder { day: string; time: string; wait?: boolean }

/** Only confirmed ones block the task. */
export interface Dependency { taskId: string; confirmed: boolean }

/** When the user intends to work on a task. Times are local, so a clock change never moves them. */
export interface ScheduledBlock extends Stored {
  /** A block belongs to a task or to a habit, never to both. */
  taskId: string | null;
  habitId?: string | null;
  day: string;
  /** HH:mm, or null for "some time that day". */
  start: string | null;
  minutes: number;
  /** Set when only this occurrence of a repeating task was moved: where the series really is. */
  usual?: { day: string; start: string | null; minutes: number } | null;
}

export const SHAPES = ["circle", "square", "triangle", "diamond", "arch", "cross"] as const;
export const TONES = ["blue", "sage", "cream", "ink"] as const;
export type Shape = (typeof SHAPES)[number];
export type ShapeTone = (typeof TONES)[number];
export type ProjectStatus = "proposed" | "active" | "paused" | "done" | "archived";
/** What happens to the open tasks of a project that ends. */
export type OpenTasks = "keep" | "release" | "archive";
export interface Project extends Stored {
  name: string;
  description: string;
  category: Category | null;
  shape: Shape;
  tone: ShapeTone;
  startDate: string | null;
  targetDate: string | null;
  status: ProjectStatus;
  /** Status to go back to when it is recovered from the archive. */
  statusBefore: ProjectStatus | null;
  notes: string;
  completedAt: string | null;
  firstSteps: string[];
}

/** How often. Only the fields of its kind count. */
export interface HabitRule {
  /** Chosen weekdays, every X days since it was really done, X different days a week, roughly every so many days, or once every X weeks or months. */
  kind: "weekdays" | "every" | "weekly" | "flexible" | "weeks" | "months";
  /** 0 = Sunday. */
  days: number[];
  every: number;
  times: number;
  /** "flexible": the good moment goes from `min` to `max` days after the last time. */
  min: number;
  max: number;
  /** The days that suit it best, for "weekly" and "weeks". If one is missed, the next day will do. */
  on?: number[];
  /** For "weekly": days from one time to the next. 2 is a day yes and a day no. */
  gap?: number;
  /** For "months": around this day of the month. */
  monthDay?: number;
}
export interface Measure { target: number; unit: string }
/** What applies from a day on. Older plans stay, so past weeks are read with the rule they had. */
export interface HabitPlan { from: string; rule: HabitRule; measure: Measure | null }
/** `to` is the day it comes back, or null while nobody has said. */
export interface Pause { from: string; to: string | null }
/** `days` null: the days it is due. */
export interface Reminder { time: string; days: number[] | null; wait?: boolean }
export type Versions = Record<EffortLevel, string>;
export interface Habit extends Stored {
  name: string;
  description: string;
  notes: string;
  category: Category;
  shape: Shape;
  tone: ShapeTone;
  effort: Energy;
  /** A hint, not an appointment. */
  time: string | null;
  startDay: string;
  plans: HabitPlan[];
  versions: Versions | null;
  pauses: Pause[];
  reminder: Reminder | null;
  status: "active" | "archived";
}
export interface HabitEntry { at: string; amount: number | null; level: EffortLevel | null; energy: Energy }
/** What happened with a habit on a day. There is one at most, with the id `habit@day`. */
export interface HabitLog extends Stored {
  habitId: string;
  day: string;
  state: "done" | "partial" | "skipped";
  entries: HabitEntry[];
  /** The amount wanted that day. */
  target: Measure | null;
  /** Comes from a task turned into a habit: it is history, but was already counted. */
  imported?: boolean;
}
export interface Routine extends Stored {
  name: string;
  part: DayPart | null;
  time: string | null;
  days: number[];
  habitIds: string[];
  reminder: Reminder | null;
  status: "active" | "paused" | "archived";
}
/** The habits a routine had on a day, and which were due, so editing it never changes the past. */
export interface RoutineLog extends Stored { routineId: string; day: string; habitIds: string[]; due: string[]; closed: boolean }
/** Shared by the whole app. The id says what it is for, so nothing is rewarded twice. */
export const REWARD_REASONS = ["start", "step", "task", "project", "habit", "routine", "return", "times", "weeks", "level", "achievement"] as const;
export type RewardReason = (typeof REWARD_REASONS)[number];
export interface Reward extends Stored {
  reason: RewardReason;
  points: number;
  /** What it was for, or null once that is gone. For achievements, which one. */
  sourceId: string | null;
  day: string;
  /** How many times or weeks, or which level. */
  amount: number | null;
  /** Kept here so the history still makes sense when its source is deleted. */
  category?: Category | null;
  projectId?: string | null;
}

export const PLACES = ["wall", "bed", "cushion", "rug", "plant", "object", "toy", "light"] as const;
export type Place = (typeof PLACES)[number];
/** The axolotl's room. There is only one record, and nothing in it can get worse. */
export interface Room extends Stored {
  /** Only the places the user has touched. The rest keep what they came with. */
  items: Partial<Record<Place, string | null>>;
  /** Items already seen in the panel, so new ones can be pointed out once. */
  seen: string[];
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
  /** What was understood of each new thing, as it was at first. Absent before version 0.11. */
  guesses?: Record<string, Guess>;
}
export interface Guess { type: ItemType; category: Category; deadline: string | null }

export type EventType = "captured" | "started" | "micro_done" | "partial" | "task_done" | "postponed" | "archived" | "energy"
  /** Things that are only recorded to recognize them. */
  | "organized" | "adapted" | "replanned" | "own_rhythm" | "greeted";
export interface ActivityEvent extends Stored {
  type: EventType;
  taskId: string | null;
  category: Category | null;
  energy: Energy;
  minutes: number | null;
  /** Recorded since version 6. Absent in older ones, never guessed. */
  stepId?: string;
  projectId?: string | null;
  /** On "task_done": the estimate it had when it was finished. */
  estimate?: { minutes: number; by: Source | null };
}

export interface Preferences extends Stored {
  tone: Tone;
  energy: Energy;
  seeded: boolean;
  /** Last calendar day the app was used. Only used to offer a gentle return. */
  lastActiveDay: string | null;
  detectPatterns: boolean;
  /** Hours used to work out free time (HH:mm). */
  dayStart: string;
  dayEnd: string;
  habitsInCalendar: boolean;
  /** Master switch for reminders, then whether to use the system's and to name the habit there. */
  reminders: boolean;
  systemNotices: boolean;
  noticeNames: boolean;
  /** What was done before there were points for it has been counted. */
  pastCounted: boolean;
  points: boolean;
  celebrations: boolean;
  sound: boolean;
  motion: "all" | "soft" | "none";
  /** Where the axolotl shows up, besides its own page. */
  petHome: boolean;
  petDone: boolean;
  petReturn: boolean;
  /** Last period chosen in "Análisis". */
  period: string | null;
  /** Lets the model comment the totals of an answer. Off unless the user asks for it. */
  aiComments: boolean;

  // --- Sobre ti
  name: string;
  picture: "initial" | "axolotl" | "photo";
  /** Reduced in the browser and stored as a data URL. Never sent anywhere. */
  photo: string | null;
  /** Each time zone and the instant since it applies, oldest first. Before the first one, Europe/Madrid. */
  zones: ZoneSpan[];
  /** A device zone the user did not want. It is not offered again. */
  zoneRefused: string | null;
  hour12: boolean;
  shortDates: boolean;
  /** Only how calendars are drawn. Weekly counts always run from Monday. */
  weekFromSunday: boolean;
  openAt: "/" | "/tareas" | "/calendario" | "/habitos";

  // --- Tu tiempo
  /** 0 = Sunday. */
  workDays: number[];
  /** Hours of a weekday when they are not the usual ones. */
  dayHours: Partial<Record<string, { start: string; end: string }>>;
  workStart: string | null;
  workEnd: string | null;
  buffer: number;
  /** Minutes that fit in a day, or null for whatever its hours allow. */
  dayLoad: number | null;
  defaultMinutes: number;
  planWith: "days" | "hours";
  smallSteps: boolean;
  taskView: "hoy" | "proximas" | "bandeja" | "proyectos" | "todas";
  taskSort: "smart" | "date" | "recent";
  taskGroup: "none" | "project" | "category";
  stepsOpen: boolean;
  searchArchived: boolean;
  calendarView: "auto" | "dia" | "semana" | "mes";
  habitView: "hoy" | "todos" | "rutinas" | "ritmo";
  energyWeight: "much" | "normal" | "none";
  /** Parts of the day when something light is preferred, said by the user. */
  lightParts: DayPart[];

  // --- Asistente
  othersInView: boolean;
  showMinutes: boolean;
  useDeadlines: boolean;
  useProject: boolean;
  suggestHabits: boolean;
  /** Things the assistant does alone that the user wants to be asked about. It can only add questions. */
  askFirst: string[];
  /** Projects, habits and routines that are never sent to the model. */
  keptPrivate: string[];

  // --- Avisos y repasos. `reminders` off means none at all.
  noticeLevel: "all" | "important" | "choose";
  noticeMine: boolean;
  noticeAppointments: boolean;
  appointmentLead: number;
  noticeDeadlines: boolean;
  noticePlans: boolean;
  noticeAwards: boolean;
  /** Most a day, or null for no limit. */
  noticeMax: number | null;
  quiet: boolean;
  quietStart: string;
  quietEnd: string;
  quietAfter: "together" | "drop";
  /** `until` null: until the user says so. */
  silence: { from: string; until: string | null } | null;
  dailyReview: boolean;
  dailyAt: string;
  weeklyReview: boolean;
  weeklyDay: number;
  weeklyAt: string;
  /** What matters in the week that starts that Monday. */
  weekFocus: { monday: string; taskIds: string[] } | null;

  // --- Apariencia y comodidad
  theme: "light" | "dark" | "system";
  accent: "blue" | "sage" | "neutral";
  textSize: "normal" | "large" | "larger";
  compact: boolean;
  contrast: boolean;
  /** "Menos cosas en pantalla". */
  calm: boolean;
  /** What Inicio shows below the next step, in order. */
  home: HomeModule[];

  // --- First time, and what is offered later, once each
  setup: "open" | "done";
  /** Whether the new kinds of notice have been explained. */
  noticesTold: boolean;
  offers: string[];
  lastOffer: string | null;
  lastCopy: string | null;
}
export interface ZoneSpan { zone: string; since: string }
export const HOME_MODULES = ["today", "advances", "tasks", "habits", "routine", "projects", "insight"] as const;
export type HomeModule = (typeof HOME_MODULES)[number];

/** A notice that was given, or that waits in the center. The id says what it is about and when, so it cannot be repeated. */
export const NOTICE_KINDS = ["mine", "appointment", "deadline", "plan", "review", "award"] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];
export interface Notice extends Stored {
  kind: NoticeKind;
  /** What it is about, and where it opens. */
  of: "task" | "habit" | "routine" | "review" | "pet";
  recordId: string | null;
  text: string;
  /** Local day and time it refers to. */
  day: string;
  time: string;
  read: boolean;
  /** It popped up. The rest went straight to the center. */
  shown: boolean;
  /** It went by with the app closed. */
  missed: boolean;
  /** "Recordar más tarde": the instant to give it again. */
  again: string | null;
  removed: boolean;
}

/** An observation the user kept, as it was that day, or does not want to see. The rest are worked out each time. */
export interface SavedInsight extends Stored {
  key: string;
  state: "saved" | "dismissed";
  title: string;
  text: string;
  facts: string[];
  from: string;
  to: string;
  /** What it said, to know if it has changed since. */
  value: string | number;
}

/** Something the user said or accepted, or a pattern they rejected (`dismissed`). The id is the key. */
export interface Memory extends Stored {
  /** Kept, but not used nor sent to the model while the user says so. */
  off?: boolean;
  status: "accepted" | "dismissed";
  source: "said" | "pattern";
  value: string | number | null;
  /** The last day it is true, for what is only for a while. */
  until?: string;
}

/** An item understood from a message and not saved yet. */
export interface DraftItem {
  id: string;
  type: ItemType;
  title: string;
  category: Category;
  priority: Level | null;
  /** The date it talks about. `dateKind` says what the date means. */
  deadline: string | null;
  dateKind: DateKind;
  /** Not clear enough yet: it goes to the inbox. */
  unclear: boolean;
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
  repeat?: Repeat | null;
  /** Asked to be told, not only to write it down. */
  reminder?: TaskReminder | null;
}

/** Must be done by then, will be done then, or happens then. */
export type DateKind = "deadline" | "plan" | "appointment";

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
  | { type: "plan"; taskId: string; day: string; start: string | null; minutes: number | null; /** The date was a plan all along, so it stops being the deadline. */ notDeadline?: boolean }
  | { type: "unplan"; taskId: string }
  | { type: "start"; taskId: string }
  | { type: "tag"; taskId: string; tag: string }
  | { type: "prioritize"; taskId: string; priority: Level }
  | { type: "assign"; taskId: string; projectId: string }
  | { type: "repeat"; taskId: string; repeat: Repeat | null }
  | { type: "project"; name: string; taskId: string | null }
  | { type: "project_status"; projectId: string; status: ProjectStatus; open?: OpenTasks }
  | { type: "habit"; name: string; rule: HabitRule; measure: Measure | null; /** The repeating task it comes from. */ taskId: string | null }
  | { type: "habit_log"; habitId: string; day: string; what: HabitInput }
  | { type: "habit_plan"; habitId: string; rule: HabitRule | null; measure: Measure | null }
  | { type: "habit_pause"; habitId: string; until: string | null }
  | { type: "habit_resume"; habitId: string }
  | { type: "habit_archive"; habitId: string }
  | { type: "habit_versions"; habitId: string; versions: Versions }
  | { type: "habit_remind"; habitId: string; time: string }
  | { type: "routine"; name: string; part: DayPart | null; habits: string[] }
  /** The whole new list: known habits by id, new ones by name. */
  | { type: "routine_habits"; routineId: string; habits: ({ id: string } | { name: string })[] }
  | { type: "routine_status"; routineId: string; status: Routine["status"] }
  | { type: "remember"; key: string; value: string | number; /** The last day it counts. */ until?: string }
  | { type: "task_remind"; taskId: string; at: TaskReminder | null }
  /** The few settings that can be changed by talking. */
  | { type: "look"; key: "theme"; value: Preferences["theme"] }
  | { type: "look"; key: "textSize"; value: Preferences["textSize"] }
  | { type: "silence"; until: string | null | "off" };

/** One thing said or tapped about a habit on a day. */
export type HabitInput =
  | { do: "done"; amount?: number | null; level?: EffortLevel | null }
  /** Adds an amount. It is done when the target is reached. */
  | { do: "add"; amount: number }
  | { do: "partial" }
  /** "Con esto me vale por hoy". */
  | { do: "enough" }
  | { do: "skip" }
  | { do: "clear" };

export const TASK_INTENTS = ["complete", "progress", "still_open", "obstacle", "change_date", "remove_date", "archive", "decompose", "merge", "depend", "plan", "unplan", "start", "assign", "repeat", "prioritize", "tag", "remind"] as const;
export type TaskIntent = (typeof TASK_INTENTS)[number];

export type Effect =
  | { do: "intent"; intent: TaskIntent; taskId: string; date: string | null; time?: string | null }
  | { do: "act"; action: Action; reply: string; next?: boolean }
  /** Several at once, as one change. */
  | { do: "act_all"; actions: Action[]; reply: string }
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
  | { type: "next"; taskId: string | null; habitId?: string | null; status: "open" };

export interface Collections {
  tasks: Task;
  projects: Project;
  blocks: ScheduledBlock;
  notes: Note;
  messages: Message;
  events: ActivityEvent;
  preferences: Preferences;
  memories: Memory;
  habits: Habit;
  habitLogs: HabitLog;
  routines: Routine;
  routineLogs: RoutineLog;
  rewards: Reward;
  room: Room;
  insights: SavedInsight;
  notices: Notice;
}
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = ["tasks", "projects", "blocks", "notes", "messages", "events", "preferences", "memories", "habits", "habitLogs", "routines", "routineLogs", "rewards", "room", "insights", "notices"];
export type Snapshot = { [K in CollectionName]: Record<string, Collections[K]> };

export type ItemType = "task" | "project" | "intention" | "concern" | "info";

export function emptySnapshot(): Snapshot {
  return { tasks: {}, projects: {}, blocks: {}, notes: {}, messages: {}, events: {}, preferences: {}, memories: {}, habits: {}, habitLogs: {}, routines: {}, routineLogs: {}, rewards: {}, room: {}, insights: {}, notices: {} };
}
