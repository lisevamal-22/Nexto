import type { Permission, Performed, Tools } from "./actions";
import { mergeChanges, overlay, type Changes } from "./changes";
import { addDays, clock, dayOf, isDay, isTime, longDay, relativeDay } from "./dates";
import { dueIn, fitsRhythm, isRoutineDay, isTreatment, logId, logOn, measureText, nextLog, number, PART_TEXT, paused, pausedOn, planAt, resumed, ruleOf, ruleText, sameRule, withPlan } from "./habits";
import { estimate, guessCategory } from "./steps";
import { capitalize, lowerFirst, plain } from "./text";
import { SHAPES, TONES, type Action, type Habit, type HabitInput, type HabitLog, type HabitRule, type Repeat, type Routine, type RoutineLog, type Snapshot, type Task } from "./types";

/** What can be done with habits and routines. Buttons and the assistant come through here. */

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const record = (tools: Tools, example = false) => ({ id: tools.id(), rev: "", createdAt: tools.now.toISOString(), example });

/** Written when a frequency follows the rhythm that was really there. */
const ownRhythm = (tools: Tools) => { const event = { ...record(tools), type: "own_rhythm" as const, taskId: null, category: null, energy: tools.energy, minutes: null }; return { [event.id]: event }; };

export function buildHabit(name: string, rule: HabitRule, over: Partial<Habit> & { measure?: Habit["plans"][number]["measure"] }, snapshot: Pick<Snapshot, "habits">, tools: Tools): Habit {
  const { measure = null, ...rest } = over;
  const count = Object.keys(snapshot.habits).length, start = rest.startDay ?? dayOf(tools.now);
  return {
    ...record(tools), name: capitalize(name.trim()).slice(0, 120), description: "", notes: "", category: guessCategory(name), shape: SHAPES[count % SHAPES.length]!, tone: TONES[count % TONES.length]!, effort: estimate(name).energy,
    time: null, versions: null, pauses: [], reminder: null, status: "active", ...rest, startDay: start, plans: rest.plans ?? [{ from: start, rule, measure }],
  };
}
export const buildRoutine = (name: string, over: Partial<Routine>, tools: Tools): Routine => ({ ...record(tools), name: capitalize(name.trim()).slice(0, 80), part: null, time: null, days: ALL_DAYS, habitIds: [], reminder: null, status: "active", ...over });

/** Keeps which habits a routine has that day, the first time something happens in it. */
function openRoutineDays(habitId: string, day: string, snapshot: Snapshot, tools: Tools): Changes {
  const fresh = Object.values(snapshot.routines).filter((routine) => routine.habitIds.includes(habitId) && isRoutineDay(routine, day) && dayOf(new Date(routine.createdAt)) <= day && !snapshot.routineLogs[logId(routine.id, day)]);
  return fresh.length ? { routineLogs: Object.fromEntries(fresh.map((routine) => { const log = routineLog(routine, day, snapshot, tools); return [log.id, log]; })) } : {};
}
const activeIn = (routine: Routine, snapshot: Snapshot) => routine.habitIds.filter((id) => snapshot.habits[id]?.status === "active");
const routineLog = (routine: Routine, day: string, snapshot: Snapshot, tools: Tools): RoutineLog => ({ ...record(tools, routine.example), id: logId(routine.id, day), routineId: routine.id, day, habitIds: activeIn(routine, snapshot), due: dueIn(routine, snapshot, day), closed: false });

/** Writes one thing about a habit on a day, or null when there is nothing to change. */
export function recordHabit(habit: Habit, day: string, input: HabitInput, snapshot: Snapshot, tools: Tools): Changes | null {
  if (!isDay(day) || day > dayOf(tools.now)) return null;
  const before = logOn(snapshot.habitLogs, habit.id, day);
  const log = nextLog(habit, before, day, input, tools);
  if (log === undefined) return null;
  const changes: Changes = { habitLogs: { [logId(habit.id, day)]: log } };
  return log ? mergeChanges(changes, openRoutineDays(habit.id, day, snapshot, tools)) : changes;
}
/** Moves what was just recorded today to yesterday, for nights that end late. */
export function countForYesterday(habit: Habit, snapshot: Snapshot, tools: Tools): Changes | null {
  const today = dayOf(tools.now), yesterday = addDays(today, -1);
  const log = logOn(snapshot.habitLogs, habit.id, today);
  if (!log) return recordHabit(habit, yesterday, { do: "done" }, snapshot, tools);
  const old = logOn(snapshot.habitLogs, habit.id, yesterday), target = planAt(habit, yesterday).measure;
  const entries = [...(old?.entries ?? []), ...log.entries];
  const total = entries.reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
  const moved: HabitLog = { ...log, id: logId(habit.id, yesterday), day: yesterday, target: old?.target ?? target, entries, state: log.state === "done" || old?.state === "done" || (!!target && total >= target.target) ? "done" : log.state };
  return mergeChanges({ habitLogs: { [log.id]: null, [moved.id]: moved } }, openRoutineDays(habit.id, yesterday, snapshot, tools));
}
export function closeRoutine(routine: Routine, day: string, snapshot: Snapshot, tools: Tools): Changes {
  const log = snapshot.routineLogs[logId(routine.id, day)] ?? routineLog(routine, day, snapshot, tools);
  return { routineLogs: { [log.id]: { ...log, closed: true } } };
}
/** A new list of habits. Today follows it; earlier days keep the one they had. */
export function changeRoutineHabits(routine: Routine, habitIds: string[], snapshot: Snapshot, tools: Tools): Changes {
  const next = { ...routine, habitIds: [...new Set(habitIds)] };
  const today = dayOf(tools.now), log = snapshot.routineLogs[logId(routine.id, today)];
  return { routines: { [routine.id]: next }, ...(log ? { routineLogs: { [log.id]: { ...log, habitIds: activeIn(next, snapshot), due: dueIn(next, snapshot, today) } } } : {}) };
}
export const pauseHabit = (habit: Habit, until: string | null, today: string): Changes => ({ habits: { [habit.id]: paused(habit, today, until) } });

const RULES: Record<Repeat["kind"], (repeat: Repeat) => HabitRule> = {
  weekdays: (repeat) => ((repeat.each ?? 1) > 1 ? ruleOf({ kind: "weeks", every: repeat.each!, on: repeat.days.slice(0, 1) }) : ruleOf({ kind: "weekdays", days: repeat.days })),
  every: (repeat) => ruleOf({ kind: "every", every: repeat.every }),
  monthly: (repeat) => ruleOf({ kind: "months", every: repeat.each ?? 1, monthDay: repeat.monthDay }),
};
export const ruleFromRepeat = (repeat: Repeat) => RULES[repeat.kind](repeat);
/** A repeating task becomes a habit. The times it was done become its history; the pending one is archived. */
function habitFromTask(task: Task, habit: Habit, snapshot: Snapshot, tools: Tools): Changes {
  const logs: Record<string, HabitLog> = {};
  const title = plain(task.title);
  for (const done of Object.values(snapshot.tasks)) {
    if (done.status !== "done" || !done.completedAt || plain(done.title) !== title) continue;
    const day = dayOf(new Date(done.completedAt)), id = logId(habit.id, day);
    logs[id] = { ...record(tools, habit.example), id, habitId: habit.id, day, state: "done", entries: [{ at: done.completedAt, amount: null, level: null, energy: tools.energy }], target: null, imported: true };
  }
  const first = Object.values(logs).map((log) => log.day).sort()[0];
  const started = first && first < habit.startDay ? { ...habit, startDay: first, plans: habit.plans.map((plan) => ({ ...plan, from: first })) } : habit;
  return { habits: { [habit.id]: started }, habitLogs: logs, tasks: { [task.id]: { ...task, status: "archived" } } };
}

// --- The assistant's side ------------------------------------------------------------

export type HabitAction = Extract<Action, { type: "habit" | `habit_${string}` | "routine" | `routine_${string}` }>;
const TYPES = new Set<string>(["habit", "habit_log", "habit_plan", "habit_pause", "habit_resume", "habit_archive", "habit_versions", "habit_remind", "routine", "routine_habits", "routine_status"]);
export const isHabitAction = (action: Action): action is HabitAction => TYPES.has(action.type);
const FROM_THE_PAGE = "Es algo de salud, así que ese cambio prefiero que lo hagas tú en su página.";

export function habitPermission(action: HabitAction): Permission {
  if (action.type === "habit") return action.taskId ? "confirm" : "direct";
  return action.type === "habit_log" ? "direct" : "confirm";
}
const badRule = (rule: HabitRule) => (rule.kind === "weekdays" && !rule.days.length ? "Falta saber qué días." : null);

export function habitProblem(action: HabitAction, snapshot: Snapshot, now: Date): string | null {
  const today = dayOf(now);
  if (action.type === "habit") {
    if (!action.name.trim()) return "Al hábito le falta un nombre.";
    if (action.taskId && !snapshot.tasks[action.taskId]) return "Esa tarea ya no existe.";
    return badRule(action.rule);
  }
  if (action.type === "routine") return action.name.trim() ? null : "A la rutina le falta un nombre.";
  if (action.type === "routine_habits" || action.type === "routine_status") {
    if (!snapshot.routines[action.routineId]) return "Esa rutina ya no existe.";
    return action.type === "routine_habits" && action.habits.some((item) => ("id" in item ? !snapshot.habits[item.id] : !item.name.trim())) ? "No encuentro alguno de esos hábitos." : null;
  }
  const habit = snapshot.habits[action.habitId];
  if (!habit) return "Ese hábito ya no existe.";
  if (habit.status === "archived") return `«${habit.name}» está en el archivo.`;
  if (action.type === "habit_log") {
    if (!isDay(action.day)) return "No he entendido el día.";
    return action.day > today ? "Ese día todavía no ha llegado." : null;
  }
  if (isTreatment(habit.name) && action.type !== "habit_remind" && action.type !== "habit_resume") return FROM_THE_PAGE;
  switch (action.type) {
    case "habit_plan": return action.rule ? badRule(action.rule) : action.measure ? null : "No he entendido el cambio.";
    case "habit_pause": return action.until !== null && (!isDay(action.until) || action.until <= today) ? "Esa fecha ya ha pasado." : null;
    case "habit_resume": return pausedOn(habit, today) ? null : `«${habit.name}» no está en pausa.`;
    case "habit_versions": return Object.values(action.versions).every((text) => text.trim()) ? null : "Falta alguna versión.";
    case "habit_remind": return isTime(action.time) ? null : "No he entendido la hora.";
    default: return null;
  }
}
export function habitVersion(action: HabitAction, snapshot: Snapshot): string {
  if (action.type === "habit") return action.taskId ? snapshot.tasks[action.taskId]?.rev ?? "" : "";
  if ("habitId" in action) return snapshot.habits[action.habitId]?.rev ?? "";
  return "routineId" in action ? snapshot.routines[action.routineId]?.rev ?? "" : "";
}

/** The ids behind a list of steps. New names become habits with the routine's days; known ones are reused. */
function resolveSteps(steps: ({ id: string } | { name: string })[], days: number[], snapshot: Snapshot, tools: Tools): { ids: string[]; habits: Record<string, Habit> } {
  const habits: Record<string, Habit> = {};
  const ids = steps.map((step) => {
    if ("id" in step) return step.id;
    const known = Object.values({ ...snapshot.habits, ...habits }).find((habit) => habit.status === "active" && plain(habit.name) === plain(step.name.trim()));
    if (known) return known.id;
    const habit = buildHabit(step.name, ruleOf({ kind: "weekdays", days }), {}, { habits: { ...snapshot.habits, ...habits } }, tools);
    habits[habit.id] = habit;
    return habit.id;
  });
  return { ids: [...new Set(ids)], habits };
}
const when = (day: string, tools: Tools) => relativeDay(day, dayOf(tools.now));

export function performHabit(action: HabitAction, snapshot: Snapshot, tools: Tools): Performed {
  const done = (changes: Changes, summary: string, why: string): Performed => ({ changes, summary, why, itemIds: [] });
  const today = dayOf(tools.now), confirmed = "Lo confirmaste.";
  switch (action.type) {
    case "habit": {
      const task = action.taskId ? snapshot.tasks[action.taskId] : undefined;
      const habit = buildHabit(action.name, action.rule, { measure: action.measure, ...(task ? { category: task.category, example: task.example, notes: task.notes } : {}) }, snapshot, tools);
      return task ? done(habitFromTask(task, habit, snapshot, tools), `«${habit.name}» es ahora un hábito`, confirmed) : done({ habits: { [habit.id]: habit } }, `Creé el hábito «${habit.name}»: ${lowerFirst(ruleText(action.rule))}`, "Me dijiste qué y cada cuánto.");
    }
    case "routine": {
      const days = ALL_DAYS, { ids, habits } = resolveSteps(action.habits.map((name) => ({ name })), days, snapshot, tools);
      const routine = buildRoutine(action.name, { part: action.part, days, habitIds: ids }, tools);
      return done({ habits, routines: { [routine.id]: routine } }, `Creé la rutina «${routine.name}»`, confirmed);
    }
    case "routine_habits": {
      const routine = snapshot.routines[action.routineId]!;
      const { ids, habits } = resolveSteps(action.habits, routine.days, snapshot, tools);
      return done(mergeChanges({ habits }, changeRoutineHabits(routine, ids, overlay(snapshot, { habits }), tools)), `Cambié los pasos de «${routine.name}»`, confirmed);
    }
    case "routine_status": {
      const routine = snapshot.routines[action.routineId]!;
      return done({ routines: { [routine.id]: { ...routine, status: action.status } } }, `«${routine.name}» pasó a ${STATUS[action.status].toLowerCase()}`, confirmed);
    }
  }
  const habit = snapshot.habits[action.habitId]!, name = `«${habit.name}»`;
  const save = (next: Habit) => ({ habits: { [habit.id]: next } });
  switch (action.type) {
    case "habit_log": return done(recordHabit(habit, action.day, action.what, snapshot, tools) ?? {}, `Apunté ${name}, ${when(action.day, tools)}: ${inputText(action.what, habit, action.day)}`, "Me lo contaste.");
    case "habit_plan": return done({ ...save(withPlan(habit, { ...(action.rule ? { rule: action.rule } : {}), ...(action.measure ? { measure: action.measure } : {}) }, today)), ...(action.rule && fitsRhythm(habit, snapshot, action.rule, today) ? { events: ownRhythm(tools) } : {}) }, `Cambié ${name}: ${lowerFirst(planText(habit, action))}`, `${confirmed} Lo anterior se queda como estaba.`);
    case "habit_pause": return done(pauseHabit(habit, action.until, today), `Puse ${name} en pausa${action.until ? ` hasta el ${longDay(action.until)}` : ""}`, confirmed);
    case "habit_resume": return done(save(resumed(habit, today)), `${name} vuelve a estar activo`, confirmed);
    case "habit_archive": return done(save({ ...habit, status: "archived" }), `Archivé ${name}`, `${confirmed} Su historial se conserva.`);
    case "habit_versions": return done(save({ ...withPlan(habit, { measure: null }, today), versions: action.versions }), `Puse tres versiones a ${name}`, "Aceptaste la propuesta.");
    case "habit_remind": return done({ ...save({ ...habit, reminder: { time: action.time, days: habit.reminder?.days ?? null } }), }, `Puse un aviso a ${name}, a las ${clock(action.time)}`, confirmed);
  }
}
const planText = (habit: Habit, action: Extract<HabitAction, { type: "habit_plan" }>) => [action.rule && ruleText(action.rule), action.measure && measureText(action.measure)].filter(Boolean).join(", ") || ruleText(planAt(habit, "9999-12-31").rule);
function inputText(input: HabitInput, habit: Habit, day: string): string {
  switch (input.do) {
    case "add": return `${number(input.amount)} ${planAt(habit, day).measure?.unit ?? ""}`.trim();
    case "partial": return "a medias";
    case "skip": return "ese día no";
    case "clear": return "sin apuntar";
    default: return "hecho";
  }
}
export const STATUS = { active: "Activa", paused: "En pausa", archived: "Archivada" } as const;

/** Before and after, in words. */
export function describeHabit(action: HabitAction, snapshot: Snapshot, today: string): { title: string; before: string; after: string; accept: string } {
  if (action.type === "habit") return { title: action.name, before: action.taskId ? "Tarea que se repite" : "No existe", after: `Hábito: ${lowerFirst(ruleText(action.rule))}${action.taskId ? ". Conserva las veces que ya la hiciste" : ""}`, accept: action.taskId ? "Convertirla en hábito" : "Crear hábito" };
  if (action.type === "routine") return { title: action.name, before: "No existe", after: [action.part && PART_TEXT[action.part], action.habits.length ? action.habits.join(", ") : "Sin pasos todavía"].filter(Boolean).join(": "), accept: "Crear rutina" };
  if (action.type === "routine_habits") {
    const routine = snapshot.routines[action.routineId];
    const names = (list: ({ id: string } | { name: string })[]) => list.map((item) => ("id" in item ? snapshot.habits[item.id]?.name ?? "" : item.name)).join(", ") || "Sin pasos";
    return { title: routine?.name ?? "", before: names((routine?.habitIds ?? []).map((id) => ({ id }))), after: names(action.habits), accept: "Cambiar los pasos" };
  }
  if (action.type === "routine_status") { const routine = snapshot.routines[action.routineId]; return { title: routine?.name ?? "", before: STATUS[routine?.status ?? "active"], after: `${STATUS[action.status]}. Sus hábitos no cambian`, accept: "Confirmar" }; }
  const habit = snapshot.habits[action.habitId];
  if (!habit) return { title: "", before: "", after: "", accept: "Confirmar" };
  const plan = planAt(habit, today), title = habit.name;
  const now = pausedOn(habit, today) ? "En pausa" : "Activo";
  switch (action.type) {
    case "habit_plan": return { title, before: [action.rule && ruleText(plan.rule), action.measure && (plan.measure ? measureText(plan.measure) : "Sin cantidad")].filter(Boolean).join(", "), after: `${planText(habit, action)}. Desde hoy; lo anterior no cambia`, accept: action.rule && sameRule(action.rule, plan.rule) && !action.measure ? "Dejarlo igual" : "Cambiarlo" };
    case "habit_pause": return { title, before: now, after: action.until ? `En pausa hasta el ${longDay(action.until)}` : "En pausa, hasta que tú digas", accept: "Pausar" };
    case "habit_resume": return { title, before: now, after: "Activo desde hoy, sin nada pendiente", accept: "Retomar" };
    case "habit_archive": return { title, before: now, after: "Archivado. Su historial se conserva y podrás recuperarlo", accept: "Archivar" };
    case "habit_versions": return { title, before: habit.versions ? "Otras versiones" : "Sin versiones", after: `${action.versions.min} · ${action.versions.mid} · ${action.versions.full}`, accept: "Usar estas versiones" };
    case "habit_remind": return { title, before: habit.reminder ? `Aviso a las ${clock(habit.reminder.time)}` : "Sin aviso", after: `Aviso a las ${clock(action.time)}, solo mientras tengas Nexto abierto`, accept: "Poner el aviso" };
    case "habit_log": return { title, before: "", after: "", accept: "Apuntarlo" };
  }
}
