import { blocksOf, currentDay, followingDay, nextOccurrence, repeatText } from "./calendar";
import { asksFirst } from "./autonomy";
import { mergeChanges, overlay, type Changes } from "./changes";
import { addDays, clock, dayOf, daysBetween, instantAt, isDay, isTime, longDay, relativeDay, timeOf } from "./dates";
import { describeHabit, habitPermission, habitProblem, habitVersion, isHabitAction, performHabit } from "./habit-actions";
import { FOR_NOW } from "./for-now";
import { PREFERENCES, preferencesOf } from "./preferences";
import { isOpen } from "./progress";
import { wouldLoop } from "./relations";
import { currentStep, estimate, finishStep, hasRecipe, ownSteps } from "./steps";
import { SHAPES, TONES, type Action, type ActivityEvent, type Category, type DraftItem, type Energy, type EventType, type Memory, type Note, type OpenTasks, type Project, type ScheduledBlock, type Snapshot, type Stored, type Task } from "./types";

export interface Tools { id(): string; now: Date; energy: Energy; /** For tasks nothing is known about. */ defaultMinutes?: number }
export type Permission = "direct" | "confirm" | "unavailable";

const KNOWN_KEYS = /^(daypart|duration:.+|affinity:.+|category:.+|now)$/;

/**
 * The only place that decides what the assistant may do by itself.
 * It looks at the action and the stored data, never at what the model claims.
 */
export function permissionOf(action: Action, snapshot: Snapshot): Permission {
  const usual = usualPermission(action, snapshot);
  // The user can make it stricter, never looser. What they have just gone through in a list needs no second question.
  return usual === "direct" && asksFirst(action.type, snapshot) && !(action.type === "create" && action.reviewed) ? "confirm" : usual;
}
function usualPermission(action: Action, snapshot: Snapshot): Permission {
  if (isHabitAction(action)) return habitPermission(action);
  switch (action.type) {
    case "create": return action.drafts.some((draft) => (draft.applyDate && draft.sameAs) || draft.dependencyConfirmed) && !action.reviewed ? "confirm" : "direct";
    case "complete": case "progress": case "steps": case "start": case "tag": case "prioritize": case "task_remind": case "look": case "silence": return "direct";
    case "plan": case "unplan": return snapshot.tasks[action.taskId]?.appointment ? "confirm" : "direct";
    case "postpone": { const task = snapshot.tasks[action.taskId]; return task && (task.deadline || task.appointment) ? "confirm" : "direct"; }
    case "deadline": case "archive": case "merge": case "depend": case "remember": case "assign": case "repeat": case "project": case "project_status": return "confirm";
    default: return "unavailable";
  }
}

/** Why an action cannot be done, or null when it can. */
export function problemWith(action: Action, snapshot: Snapshot, now: Date): string | null {
  if (!action || typeof action !== "object") return "No reconozco esa acción.";
  if (action.type === "create") return action.drafts.length && action.drafts.every((draft) => draft.title.trim()) ? null : "No hay nada que guardar.";
  if (action.type === "remember") return !KNOWN_KEYS.test(action.key) || (action.key === FOR_NOW && !isDay(action.until ?? null)) ? "Eso no es algo que pueda recordar." : action.until && action.until < dayOf(now) ? "Esa fecha ya ha pasado." : null;
  if (isHabitAction(action)) return habitProblem(action, snapshot, now);
  if (permissionOf(action, snapshot) === "unavailable") return "Eso no puedo hacerlo desde aquí.";
  if (action.type === "project_status") return snapshot.projects[action.projectId] ? null : "Ese proyecto ya no existe.";
  if (action.type === "project") return action.name.trim() ? null : "Al proyecto le falta un nombre.";
  if (action.type === "look") return (action.key === "theme" ? ["light", "dark", "system"] : ["normal", "large", "larger"]).includes(action.value) ? null : "Eso no puedo cambiarlo así.";
  if (action.type === "silence") return !action.until || action.until === "off" || Date.parse(action.until) > now.getTime() ? null : "Ese momento ya ha pasado.";
  const task = snapshot.tasks[action.taskId];
  if (!task) return "Esa tarea ya no existe.";
  if (!isOpen(task)) return `«${task.title}» ya no está pendiente.`;
  const day = action.type === "plan" ? action.day : action.type === "postpone" || action.type === "deadline" ? action.date : null;
  if (action.type === "plan" || action.type === "postpone" || day !== null) {
    if (!isDay(day)) return "No he entendido la fecha.";
    if (day < dayOf(now)) return "Esa fecha ya ha pasado.";
  }
  if (action.type === "plan" && action.start !== null && !isTime(action.start)) return "No he entendido la hora.";
  if (action.type === "task_remind" && action.at) {
    if (!isDay(action.at.day) || !isTime(action.at.time)) return "No he entendido cuándo.";
    if (`${action.at.day} ${action.at.time}` <= `${dayOf(now)} ${timeOf(now)}`) return "Ese momento ya ha pasado.";
  }
  if (action.type === "steps" && !action.steps.length) return "No he encontrado pasos claros.";
  if (action.type === "assign" && !snapshot.projects[action.projectId]) return "Ese proyecto ya no existe.";
  if (action.type === "tag" && !action.tag.trim()) return "Falta la etiqueta.";
  if (action.type === "repeat" && action.repeat?.kind === "weekdays" && !action.repeat.days.length) return "Falta saber qué días.";
  if (action.type === "depend") {
    const other = snapshot.tasks[action.onId];
    if (!other || !isOpen(other) || wouldLoop(snapshot.tasks, action.taskId, action.onId)) return "Esa dependencia no tiene sentido ahora.";
  }
  if (action.type === "merge") { const twin = snapshot.tasks[action.duplicateId]; if (action.duplicateId === action.taskId || !twin || !isOpen(twin)) return "No encuentro las dos tareas."; }
  return null;
}

/** Changes whenever anything a confirmation shows has changed. */
export function versionOf(action: Action, snapshot: Snapshot): string {
  if (isHabitAction(action)) return habitVersion(action, snapshot);
  if ("projectId" in action && !("taskId" in action)) return snapshot.projects[action.projectId]?.rev ?? "";
  if (!("taskId" in action) || !action.taskId) return "";
  return [snapshot.tasks[action.taskId]?.rev ?? "", ...blocksOf(snapshot, action.taskId).map((block) => block.rev)].join("|");
}

export const base = (tools: Tools, example = false): Stored => ({ id: tools.id(), rev: "", createdAt: tools.now.toISOString(), example });

export function eventFor(type: EventType, task: Task | null, tools: Tools, minutes: number | null = null, stepId?: string): Record<string, ActivityEvent> {
  const record: ActivityEvent = { ...base(tools, task?.example), type, taskId: task?.id ?? null, category: task?.category ?? null, energy: tools.energy, minutes, projectId: task?.projectId ?? null, ...(stepId ? { stepId } : {}), ...(type === "task_done" && task ? { estimate: { minutes: task.estimateMin, by: task.estimateBy ?? null } } : {}) };
  return { [record.id]: record };
}

export function buildTask(title: string, category: Category, over: Partial<Task>, tools: Tools): Task {
  const guess = estimate(title);
  return {
    ...base(tools), title, description: "", category, projectId: null, tags: [], notes: "", priority: null, prioritySource: null, deadline: null, deadlineConfirmed: false, appointment: false,
    estimateMin: hasRecipe(title) ? guess.minutes : tools.defaultMinutes ?? guess.minutes, estimateBy: "assistant", actualMin: null, energy: guess.energy, startDifficulty: guess.difficulty, status: "todo", postponedUntil: null,
    microactions: [{ id: tools.id(), title: guess.first.title, minutes: guess.first.minutes, doneAt: null, auto: true }], dependsOn: [], repeat: null, completedAt: null, ...over,
  };
}
export function buildBlock(taskId: string, day: string, start: string | null, minutes: number, tools: Tools, example = false): ScheduledBlock {
  return { ...base(tools, example), taskId, day, start, minutes: Math.min(720, Math.max(5, Math.round(minutes))) };
}
export function buildProject(name: string, over: Partial<Project>, snapshot: Snapshot, tools: Tools): Project {
  const count = Object.keys(snapshot.projects).length;
  return { ...base(tools), name, description: "", category: null, shape: SHAPES[count % SHAPES.length]!, tone: TONES[count % TONES.length]!, startDate: null, targetDate: null, status: "active", statusBefore: null, notes: "", completedAt: null, firstSteps: [], ...over };
}

/** Finishes a task. A repeating one leaves its next occurrence ready, in the same change. */
export function finishTask(task: Task, snapshot: Snapshot, tools: Tools, minutes: number | null = null): Changes {
  const at = tools.now.toISOString();
  const changes: Changes = { tasks: { [task.id]: { ...task, status: "done", completedAt: at, postponedUntil: null } }, events: eventFor("task_done", task, tools, minutes) };
  if (!task.repeat) return changes;
  const today = dayOf(tools.now);
  const blocks = blocksOf(snapshot, task.id), last = blocks.at(-1);
  const slot = last?.usual ?? last;
  const planned = last && currentDay(task.repeat, last.usual && last.usual.day > last.day ? last.usual.day : last.day, today);
  const day = followingDay(task.repeat, planned ?? null, today);
  const ids = new Map(task.microactions.map((step) => [step.id, tools.id()]));
  const next: Task = {
    ...task, ...base(tools, task.example), status: "todo", completedAt: null, actualMin: null, postponedUntil: null, deadline: null, deadlineConfirmed: false,
    microactions: task.microactions.filter((step) => step.minutes > 0 && !step.pieceOf).map((step) => ({ ...step, id: ids.get(step.id)!, doneAt: null, half: false })),
  };
  // The finished one keeps the day it was really about.
  if (last) changes.blocks = { [last.id]: { ...last, day: last.day < today ? currentDay(task.repeat, last.day, today) : last.day } };
  // Its reminder goes with it, just as far from the new day as it was from the old one.
  if (task.reminder) next.reminder = { ...task.reminder, day: addDays(task.reminder.day, Math.max(1, daysBetween(planned ?? task.reminder.day, day))) };
  const block = buildBlock(next.id, day, slot?.start ?? null, slot?.minutes ?? task.estimateMin, tools, task.example);
  changes.tasks![task.id] = { ...changes.tasks![task.id]!, repeat: null };
  changes.tasks![next.id] = next;
  changes.blocks = { ...changes.blocks, [block.id]: block };
  return changes;
}

/** Leaves this occurrence out and waits for the next one. */
export function skipOccurrence(task: Task, snapshot: Snapshot, tools: Tools): Changes {
  const today = dayOf(tools.now), block = blocksOf(snapshot, task.id).at(-1);
  if (!task.repeat || !block) return {};
  const slot = block.usual ?? block;
  const day = nextOccurrence(task.repeat, currentDay(task.repeat, slot.day > block.day ? slot.day : block.day, today));
  return { blocks: { [block.id]: { ...block, day, start: slot.start, minutes: slot.minutes, usual: null } } };
}

/** Puts a task on a day. In a series it moves only this occurrence. Moves its next session, or adds the first one. Never touches the deadline. */
export function planTask(task: Task, day: string, start: string | null | undefined, minutes: number | null, snapshot: Snapshot, tools: Tools, changed = false): Changes {
  const today = dayOf(tools.now);
  const next = blocksOf(snapshot, task.id).find((block) => task.repeat || block.day >= today);
  const usual = next && task.repeat ? { usual: next.usual ?? { day: currentDay(task.repeat, next.day, today), start: next.start, minutes: next.minutes } } : {};
  const block = next ? { ...next, ...usual, day, start: start === undefined ? next.start : start, minutes: minutes ?? next.minutes } : buildBlock(task.id, day, start ?? null, minutes ?? Math.min(task.estimateMin, 120), tools, task.example);
  const settled = changed || task.status === "inbox" || task.postponedUntil;
  return { blocks: { [block.id]: block }, ...(settled ? { tasks: { [task.id]: { ...task, status: task.status === "inbox" ? "todo" : task.status, postponedUntil: null } } } : {}) };
}
/** Out of sight until a day. Sessions planned before it no longer make sense; past ones stay as history. */
export function postponeTask(task: Task, until: string, snapshot: Snapshot, tools: Tools): Changes {
  const today = dayOf(tools.now), day = dayOf(new Date(until));
  const early = task.repeat || task.appointment ? [] : blocksOf(snapshot, task.id).filter((block) => block.day >= today && block.day < day);
  return { tasks: { [task.id]: { ...task, postponedUntil: until } }, events: eventFor("postponed", task, tools), ...(early.length ? { blocks: Object.fromEntries(early.map((block) => [block.id, null])) } : {}) };
}
/** Some progress on the current step, without finishing it. */
export function halfStep(task: Task): string | undefined {
  const { microId } = currentStep(task);
  return task.microactions.find((step) => step.id === microId)?.pieceOf ?? microId ?? undefined;
}
export function halfDone(task: Task): Partial<Task> {
  const target = halfStep(task);
  return { status: "doing", microactions: task.microactions.map((step) => (step.id === target ? { ...step, half: true } : step)) };
}
const started = (task: Task): Task["status"] => (isOpen(task) ? "doing" : task.status);
export function stepDone(task: Task, stepId: string, minutes: number | null, tools: Tools): Changes {
  return { tasks: { [task.id]: { ...task, status: started(task), microactions: finishStep(task.microactions, stepId, tools.now.toISOString()), actualMin: minutes === null ? task.actualMin : (task.actualMin ?? 0) + minutes } }, events: eventFor("micro_done", task, tools, minutes, stepId) };
}

export interface Performed { changes: Changes; summary: string; why: string; itemIds: string[] }
export const PROJECT_STATUS_TEXT = { proposed: "Propuesto", active: "Activo", paused: "En pausa", done: "Terminado", archived: "Archivado" } as const;
export const setProjectStatus = (project: Project, status: Project["status"], at: string): Project => ({ ...project, status, statusBefore: status === "archived" ? project.status : null, completedAt: status === "done" ? at : null });

/** Changes the status of a project and, when it ends, does what was decided with its open tasks. */
export function closeProject(project: Project, status: Project["status"], open: OpenTasks, snapshot: Snapshot, at: string): Changes {
  const tasks = open === "keep" ? [] : Object.values(snapshot.tasks).filter((task) => task.projectId === project.id && isOpen(task));
  return {
    projects: { [project.id]: setProjectStatus(project, status, at) },
    ...(tasks.length ? { tasks: Object.fromEntries(tasks.map((task) => [task.id, open === "archive" ? { ...task, status: "archived" as const } : { ...task, projectId: null }])) } : {}),
  };
}

export function perform(action: Action, snapshot: Snapshot, tools: Tools): Performed {
  const done = (changes: Changes, summary: string, why: string, itemIds: string[] = []): Performed => ({ changes, summary, why, itemIds });
  if (isHabitAction(action)) return performHabit(action, snapshot, tools);
  if (action.type === "create") return create(action, snapshot, tools);
  if (action.type === "remember") {
    const memory: Memory = { ...base(tools), id: action.key, status: "accepted", source: "said", value: action.value, ...(action.until ? { until: action.until } : {}) };
    return done({ memories: { [action.key]: memory } }, "Guardé una preferencia tuya", "Me lo dijiste y lo confirmaste.");
  }
  const at = tools.now.toISOString();
  if (action.type === "project") {
    const project = buildProject(action.name.trim(), {}, snapshot, tools);
    const task = action.taskId ? snapshot.tasks[action.taskId] : undefined;
    return done({ projects: { [project.id]: project }, ...(task ? { tasks: { [task.id]: { ...task, projectId: project.id } } } : {}) }, `Creé el proyecto «${project.name}»`, "Lo confirmaste.");
  }
  if (action.type === "project_status") {
    const project = snapshot.projects[action.projectId]!;
    return done(closeProject(project, action.status, action.open ?? "keep", snapshot, at), `«${project.name}» pasó a ${PROJECT_STATUS_TEXT[action.status].toLowerCase()}`, "Lo confirmaste.");
  }
  if (action.type === "look" || action.type === "silence") {
    const patch = action.type === "look" ? { [action.key]: action.value } : { silence: action.until === "off" ? null : { from: at, until: action.until } };
    return done({ preferences: { [PREFERENCES]: { ...preferencesOf(snapshot), ...patch } } }, describe(action, snapshot).after, "Me lo pediste.");
  }
  const task = snapshot.tasks[action.taskId]!;
  const update = (patch: Partial<Task>, event?: EventType): Changes => ({ tasks: { [task.id]: { ...task, ...patch } }, ...(event ? { events: eventFor(event, task, tools) } : {}) });
  switch (action.type) {
    case "complete": return done(finishTask(task, snapshot, tools), `Terminaste «${task.title}»`, "Me dijiste que ya estaba.");
    case "progress": return done({ tasks: update(halfDone(task)).tasks, events: eventFor("partial", task, tools, null, halfStep(task)) }, `Avanzaste en «${task.title}»`, "Me contaste que habías hecho una parte.");
    case "steps":
      return done(update({ microactions: [...ownSteps(task.microactions).filter((step) => step.doneAt), ...action.steps.map((step) => ({ id: tools.id(), ...step, doneAt: null }))] }), `Dividí «${task.title}» en ${action.steps.length} pasos`, "Para que sea más fácil avanzar por partes.");
    case "postpone": return done(postponeTask(task, instantAt(action.date, 6), snapshot, tools), `Dejé «${task.title}» para el ${longDay(action.date)}`, "Me dijiste que ahora no.");
    case "deadline": return done(update({ deadline: action.date, deadlineConfirmed: !!action.date, ...(action.date ? { postponedUntil: null } : {}) }), action.date ? `Cambié la fecha límite de «${task.title}» al ${longDay(action.date)}` : `Quité la fecha límite de «${task.title}»`, "Lo confirmaste.");
    case "archive": return done(update({ status: "archived" }, "archived"), `Archivé «${task.title}»`, "Confirmaste que ya no hacía falta. Puedes recuperarla en Tareas.");
    case "depend": return done(update({ dependsOn: [...task.dependsOn.filter((link) => link.taskId !== action.onId), { taskId: action.onId, confirmed: true }] }), `«${task.title}» va después de «${snapshot.tasks[action.onId]!.title}»`, "Lo confirmaste.");
    case "plan": {
      const next = blocksOf(snapshot, task.id).find((item) => task.repeat || item.day >= dayOf(tools.now));
      const moved = next && next.day !== action.day ? { events: eventFor("replanned", task, tools) } : {};
      return done({ ...planTask(action.notDeadline ? { ...task, deadline: null, deadlineConfirmed: false } : task, action.day, action.start ?? undefined, action.minutes, snapshot, tools, action.notDeadline), ...moved }, `Puse «${task.title}» el ${longDay(action.day)}${action.start ? ` a las ${clock(action.start)}` : ""}`, task.appointment ? "Lo confirmaste." : action.notDeadline ? "Me dijiste que ese era el día, no el límite." : "Me lo pediste. La fecha límite no cambia.");
    }
    case "unplan": return done({ blocks: Object.fromEntries(blocksOf(snapshot, task.id).filter((block) => task.repeat || block.day >= dayOf(tools.now)).map((block) => [block.id, null])), ...(task.appointment ? { tasks: { [task.id]: { ...task, appointment: false } } } : {}) }, `Saqué «${task.title}» del calendario`, "La tarea sigue guardada.");
    case "start": return done(update({ status: "doing" }, "started"), `«${task.title}» está en marcha`, "Me lo dijiste.");
    case "task_remind": return done(update({ reminder: action.at }), action.at ? `Puse un aviso a «${task.title}»: ${relativeDay(action.at.day, dayOf(tools.now))}, a las ${clock(action.at.time)}` : `Quité el aviso de «${task.title}»`, "Me lo pediste.");
    case "tag": return done(update({ tags: [...new Set([...task.tags, action.tag.trim().toLowerCase()])] }), `Etiqueté «${task.title}» con «${action.tag.trim().toLowerCase()}»`, "Me lo pediste.");
    case "prioritize": return done(update({ priority: action.priority, prioritySource: "assistant" }), `Sugerí una prioridad para «${task.title}»`, "Por lo que me contaste. Puedes cambiarla.");
    case "assign": return done(update({ projectId: action.projectId, status: task.status === "inbox" ? "todo" : task.status }), `«${task.title}» pasó a «${snapshot.projects[action.projectId]!.name}»`, "Lo confirmaste.");
    case "repeat": {
      const planned = blocksOf(snapshot, task.id).length > 0, today = dayOf(tools.now);
      // Without a day there is nothing to repeat from: it starts on the first one that fits.
      const block = action.repeat && !planned ? buildBlock(task.id, currentDay(action.repeat, addDays(today, -1), today), null, task.estimateMin, tools, task.example) : null;
      return done({ ...update({ repeat: action.repeat }), ...(block ? { blocks: { [block.id]: block } } : {}) }, action.repeat ? `«${task.title}» se repite: ${repeatText(action.repeat).toLowerCase()}` : `«${task.title}» ya no se repite`, "Lo confirmaste.");
    }
    case "merge": {
      const twin = snapshot.tasks[action.duplicateId]!;
      const kept: Task = { ...task, microactions: [...task.microactions, ...twin.microactions.filter((step) => step.doneAt)], actualMin: task.actualMin === null && twin.actualMin === null ? null : (task.actualMin ?? 0) + (twin.actualMin ?? 0) };
      return done({ tasks: { [task.id]: kept, [twin.id]: { ...twin, status: "archived" } } }, `Uní «${twin.title}» con «${task.title}»`, "Confirmaste que eran la misma.");
    }
  }
}

function create(action: Extract<Action, { type: "create" }>, snapshot: Snapshot, tools: Tools): Performed {
  const tasks: Record<string, Task> = {}, notes: Record<string, Note> = {}, projects: Record<string, Project> = {}, blocks: Record<string, ScheduledBlock> = {};
  const realId = (draft: DraftItem | undefined) => (draft ? (draft.sameAs && draft.useExisting ? draft.sameAs : draft.id) : null);
  const itemIds: string[] = [];
  for (const draft of action.drafts) {
    const { id } = draft;
    const shared = { ...base(tools), id };
    const title = draft.title.trim();
    const existing = draft.sameAs && draft.useExisting ? snapshot.tasks[draft.sameAs] : null;
    itemIds.push(existing?.id ?? id);
    const before = action.drafts.find((other) => other.id === draft.dependsOn);
    // Only an answer from the user turns a guess into a real dependency.
    const link = before && (draft.dependencyConfirmed || !action.reviewed) && before.type === "task" ? { taskId: realId(before)!, confirmed: action.reviewed && draft.dependencyConfirmed } : null;
    if (draft.type === "task" && existing) {
      const dated = draft.applyDate && draft.deadline;
      const patch: Partial<Task> = { ...(dated && draft.dateKind === "deadline" ? { deadline: draft.deadline, deadlineConfirmed: true } : {}), ...(link ? { dependsOn: [...existing.dependsOn, link] } : {}) };
      if (Object.keys(patch).length) tasks[existing.id] = { ...existing, ...patch };
      if (dated && draft.dateKind !== "deadline") Object.assign(blocks, planTask(existing, draft.deadline!, draft.time, null, snapshot, tools).blocks);
    } else if (draft.type === "task") {
      const learned = snapshot.memories[`duration:${draft.category}`];
      const appointment = draft.dateKind === "appointment" && !!draft.deadline && !!draft.time;
      const deadline = draft.dateKind === "deadline" ? draft.deadline : null;
      const estimateMin = learned?.status === "accepted" && !learned.off ? Number(learned.value) : draft.estimateMin;
      tasks[id] = buildTask(title, draft.category, {
        id, priority: draft.priority, prioritySource: draft.priority === null ? null : "assistant", deadline, deadlineConfirmed: !!deadline && (action.reviewed || !draft.dateGuessed), appointment,
        estimateMin, energy: draft.energy, startDifficulty: draft.startDifficulty, projectId: draft.projectId && snapshot.projects[draft.projectId] ? draft.projectId : null,
        microactions: draft.firstStep && !appointment ? [{ id: tools.id(), ...draft.firstStep, doneAt: null, auto: true }] : [], dependsOn: link ? [link] : [], repeat: draft.repeat ?? null, ...(draft.reminder ? { reminder: draft.reminder } : {}),
        status: action.done ? "done" : draft.unclear ? "inbox" : "todo", ...(action.done ? { completedAt: tools.now.toISOString() } : {}),
      }, tools);
      if (draft.dateKind !== "deadline" && draft.deadline) { const block = buildBlock(id, draft.deadline, draft.time, Math.min(estimateMin, 120), tools); blocks[block.id] = block; }
      else if (draft.repeat) { const today = dayOf(tools.now), block = buildBlock(id, draft.repeat.kind === "every" ? today : currentDay(draft.repeat, addDays(today, -1), today), draft.time, Math.min(estimateMin, 120), tools); blocks[block.id] = block; }
    } else if (draft.type === "project") projects[id] = buildProject(title, { id, status: "proposed", firstSteps: draft.projectSteps, category: draft.category }, { ...snapshot, projects: { ...snapshot.projects, ...projects } }, tools);
    else notes[id] = { ...shared, kind: draft.type, text: title, firstStep: draft.type === "intention" ? draft.firstStep?.title ?? null : null };
  }
  const count = Object.keys(tasks).length + Object.keys(notes).length + Object.keys(projects).length;
  const events = action.done ? mergeChanges(...Object.values(tasks).map((task) => ({ events: eventFor("task_done", task, tools) }))).events : eventFor("captured", null, tools);
  return { changes: { tasks, notes, projects, blocks, events }, summary: action.done ? `Apunté como hecho «${action.drafts[0]!.title}»` : `Guardé lo que me contaste (${count} ${count === 1 ? "elemento" : "elementos"})`, why: action.reviewed ? "Revisaste la lista y la guardaste." : "Me lo contaste en Desbloquear.", itemIds };
}

/** Several actions as one reversible change. */
export function performAll(actions: Action[], snapshot: Snapshot, tools: Tools): Performed {
  let working = snapshot;
  const results = actions.map((action) => { const result = perform(action, working, tools); working = overlay(working, result.changes); return result; });
  return { changes: mergeChanges(...results.map((result) => result.changes)), summary: results.map((result) => result.summary).join(". "), why: results[0]?.why ?? "", itemIds: results.flatMap((result) => result.itemIds) };
}

/** Before and after, in words, for a confirmation. */
export function describe(action: Action, snapshot: Snapshot, today = dayOf(new Date())): { title: string; before: string; after: string; accept: string } {
  if (isHabitAction(action)) return describeHabit(action, snapshot, today);
  const task = "taskId" in action && action.taskId ? snapshot.tasks[action.taskId] : undefined;
  const title = task?.title ?? "";
  const block = task && blocksOf(snapshot, task.id).at(-1);
  const at = (day: string | null | undefined, start?: string | null) => (day ? `${longDay(day)}${start ? `, ${clock(start)}` : ""}` : "Sin fecha");
  const project = (id: string | null | undefined) => (id && snapshot.projects[id]?.name) || "Sin proyecto";
  switch (action.type) {
    case "deadline": return { title, before: at(task?.deadline), after: at(action.date), accept: action.date ? "Cambiar fecha" : "Quitar fecha" };
    case "postpone": return { title, before: task?.appointment ? at(block?.day, block?.start) : at(task?.deadline), after: `No la verás hasta el ${longDay(action.date)}`, accept: "Dejarla para luego" };
    case "plan": return { title, before: at(block?.day, block?.start), after: at(action.day, action.start ?? block?.start), accept: task?.appointment ? "Mover la cita" : "Ponerla ahí" };
    case "unplan": return { title, before: at(block?.day, block?.start), after: "Fuera del calendario. La tarea se queda", accept: "Quitarla del calendario" };
    case "archive": return { title, before: "Pendiente", after: `${task?.repeat ? "Archivada, y deja de repetirse" : "Archivada"}. Podrás recuperarla en Tareas`, accept: "Archivar" };
    case "merge": return { title, before: `También tienes «${snapshot.tasks[action.duplicateId]?.title ?? ""}»`, after: "Se quedan en una sola, con lo ya hecho", accept: "Unirlas" };
    case "depend": return { title, before: "Se puede hacer cuando quieras", after: `Espera a que termines «${snapshot.tasks[action.onId]?.title ?? ""}»`, accept: "Sí, va después" };
    case "assign": return { title, before: project(task?.projectId), after: project(action.projectId), accept: "Cambiar de proyecto" };
    case "repeat": return { title, before: task?.repeat ? repeatText(task.repeat) : "No se repite", after: action.repeat ? repeatText(action.repeat) : "No se repite", accept: action.repeat ? "Repetirla" : "Dejar de repetirla" };
    case "project": return { title: action.name, before: "No existe", after: task ? `Proyecto nuevo, con «${title}» dentro` : "Proyecto nuevo, vacío", accept: "Crear proyecto" };
    case "project_status": { const { name = "", status = "active" } = snapshot.projects[action.projectId] ?? {}; return { title: name, before: PROJECT_STATUS_TEXT[status], after: `${PROJECT_STATUS_TEXT[action.status]}${action.status === "active" ? "" : ". Sus tareas dejan de proponerse, sin cambiar"}`, accept: "Confirmar" }; }
    case "remember": return { title: "Una preferencia tuya", before: "No la tengo en cuenta", after: "La tengo en cuenta siempre. Puedes borrarla en Configuración", accept: "Recordarlo" };
    // From here on, things it does alone unless the user prefers to be asked.
    case "create": return { title: action.drafts.map((draft) => draft.title).join(", "), before: "Sin guardar", after: "Guardado en tus tareas", accept: "Guardar" };
    case "complete": return { title, before: "Pendiente", after: "Terminada", accept: "Darla por terminada" };
    case "progress": return { title, before: "Como estaba", after: "Con un avance apuntado", accept: "Apuntarlo" };
    case "steps": return { title, before: "Sin dividir", after: action.steps.map((step) => step.title).join(". "), accept: "Dividirla así" };
    case "start": return { title, before: "Pendiente", after: "En marcha", accept: "Ponerme con ella" };
    case "tag": return { title, before: task?.tags.join(", ") || "Sin etiquetas", after: `Con «${action.tag.trim().toLowerCase()}»`, accept: "Etiquetarla" };
    case "prioritize": return { title, before: "Como estaba", after: `Prioridad ${{ 1: "baja", 2: "media", 3: "alta" }[action.priority]}`, accept: "Cambiarla" };
    case "task_remind": { const say = (when: { day: string; time: string } | null | undefined) => (when ? `Aviso ${relativeDay(when.day, today)}, a las ${clock(when.time)}` : "Sin aviso"); return { title, before: say(task?.reminder), after: say(action.at), accept: action.at ? "Poner el aviso" : "Quitar el aviso" }; }
    case "look": return action.key === "theme" ? { title: "Apariencia", before: LOOK[preferencesOf(snapshot).theme], after: LOOK[action.value], accept: "Cambiarla" } : { title: "Tamaño de letra", before: LOOK[preferencesOf(snapshot).textSize], after: LOOK[action.value], accept: "Cambiarlo" };
    case "silence": return { title: "Avisos", before: preferencesOf(snapshot).silence ? "En silencio" : "Como siempre", after: action.until === "off" ? "Avisos activos otra vez" : action.until ? `Avisos en silencio hasta ${relativeDay(dayOf(new Date(action.until)), today)}, a las ${clock(timeOf(new Date(action.until)))}` : "Avisos en silencio hasta que lo cambies", accept: "Confirmar" };
  }
}
const LOOK = { light: "Tema claro", dark: "Tema oscuro", system: "Tema como el de tu dispositivo", normal: "Letra normal", large: "Letra grande", larger: "Letra muy grande" };

export const nextMonday = (today: string) => { const day = new Date(`${today}T00:00:00Z`).getUTCDay(); return addDays(today, ((8 - day) % 7) || 7); };
