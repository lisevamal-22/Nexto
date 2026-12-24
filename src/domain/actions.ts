import { mergeChanges, overlay, type Changes } from "./changes";
import { addDays, dayOf, instantAt, longDay } from "./dates";
import { estimate } from "./steps";
import type { Action, ActivityEvent, Category, DraftItem, Energy, EventType, Memory, Note, Project, Snapshot, Stored, Task } from "./types";

export interface Tools { id(): string; now: Date; energy: Energy }
export type Permission = "direct" | "confirm" | "unavailable";

const KNOWN_KEYS = /^(daypart|duration:.+|affinity:.+)$/;
const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

/**
 * The only place that decides what the assistant may do by itself.
 * It looks at the action and the stored data, never at what the model claims.
 */
export function permissionOf(action: Action, snapshot: Snapshot): Permission {
  switch (action.type) {
    case "create": return action.drafts.some((draft) => (draft.applyDate && draft.sameAs) || draft.dependencyConfirmed) && !action.reviewed ? "confirm" : "direct";
    case "complete": case "progress": case "steps": return "direct";
    case "postpone": { const task = snapshot.tasks[action.taskId]; return task && (task.deadline || task.time) ? "confirm" : "direct"; }
    case "deadline": case "archive": case "merge": case "depend": case "remember": return "confirm";
    default: return "unavailable";
  }
}

/** Why an action cannot be done, or null when it can. */
export function problemWith(action: Action, snapshot: Snapshot, now: Date): string | null {
  if (!action || typeof action !== "object") return "No reconozco esa acción.";
  if (action.type === "create") return action.drafts.length && action.drafts.every((draft) => draft.title.trim()) ? null : "No hay nada que guardar.";
  if (action.type === "remember") return KNOWN_KEYS.test(action.key) ? null : "Eso no es algo que pueda recordar.";
  if (permissionOf(action, snapshot) === "unavailable") return "Eso no puedo hacerlo desde aquí.";
  const task = snapshot.tasks[action.taskId];
  if (!task) return "Esa tarea ya no existe.";
  if (task.status !== "open") return `«${task.title}» ya no está pendiente.`;
  if (action.type === "postpone" || (action.type === "deadline" && action.date !== null)) {
    if (!isDay(action.date)) return "No he entendido la fecha.";
    if (action.date < dayOf(now)) return "Esa fecha ya ha pasado.";
  }
  if (action.type === "steps" && !action.steps.length) return "No he encontrado pasos claros.";
  if (action.type === "depend" && (action.onId === action.taskId || snapshot.tasks[action.onId]?.status !== "open" || snapshot.tasks[action.onId]?.dependsOn?.taskId === action.taskId)) return "Esa dependencia no tiene sentido ahora.";
  if (action.type === "merge" && (action.duplicateId === action.taskId || snapshot.tasks[action.duplicateId]?.status !== "open")) return "No encuentro las dos tareas.";
  return null;
}

export const base = (tools: Tools, example = false): Stored => ({ id: tools.id(), rev: "", createdAt: tools.now.toISOString(), example });

export function eventFor(type: EventType, task: Task | null, tools: Tools, minutes: number | null = null): Record<string, ActivityEvent> {
  const record: ActivityEvent = { ...base(tools, task?.example), type, taskId: task?.id ?? null, category: task?.category ?? null, energy: tools.energy, minutes };
  return { [record.id]: record };
}

export function buildTask(title: string, category: Category, over: Partial<Task>, tools: Tools): Task {
  const guess = estimate(title);
  return {
    ...base(tools), title, description: "", category, projectId: null, priority: 2, deadline: null, deadlineConfirmed: false, time: null,
    estimateMin: guess.minutes, actualMin: null, energy: guess.energy, startDifficulty: guess.difficulty, status: "open", postponedUntil: null,
    microactions: [{ id: tools.id(), title: guess.first.title, minutes: guess.first.minutes, doneAt: null }], dependsOn: null, completedAt: null, ...over,
  };
}

export interface Performed { changes: Changes; summary: string; why: string; itemIds: string[] }

export function perform(action: Action, snapshot: Snapshot, tools: Tools): Performed {
  const done = (changes: Changes, summary: string, why: string, itemIds: string[] = []): Performed => ({ changes, summary, why, itemIds });
  if (action.type === "create") return create(action, snapshot, tools);
  if (action.type === "remember") {
    const memory: Memory = { ...base(tools), id: action.key, status: "accepted", source: "said", value: action.value };
    return done({ memories: { [action.key]: memory } }, "Guardé una preferencia tuya", "Me lo dijiste y lo confirmaste.");
  }
  const task = snapshot.tasks[action.taskId]!;
  const update = (patch: Partial<Task>, event?: EventType): Changes => ({ tasks: { [task.id]: { ...task, ...patch } }, ...(event ? { events: eventFor(event, task, tools) } : {}) });
  const at = tools.now.toISOString();
  switch (action.type) {
    case "complete": return done(update({ status: "done", completedAt: at }, "task_done"), `Terminaste «${task.title}»`, "Me dijiste que ya estaba.");
    case "progress": {
      const index = task.microactions.findIndex((micro) => !micro.doneAt);
      const microactions = [...task.microactions];
      microactions.splice(index === -1 ? microactions.length : index, 0, { id: tools.id(), title: "Una parte hecha", minutes: 0, doneAt: at });
      return done(update({ microactions }, "partial"), `Avanzaste en «${task.title}»`, "Me contaste que habías hecho una parte.");
    }
    case "steps":
      return done(update({ microactions: [...task.microactions.filter((micro) => micro.doneAt), ...action.steps.map((step) => ({ id: tools.id(), ...step, doneAt: null }))] }), `Dividí «${task.title}» en ${action.steps.length} pasos`, "Para que sea más fácil avanzar por partes.");
    case "postpone": return done(update({ postponedUntil: instantAt(action.date, 6) }, "postponed"), `Dejé «${task.title}» para el ${longDay(action.date)}`, "Me dijiste que ahora no. No tenía fecha límite.");
    case "deadline": return done(update({ deadline: action.date, deadlineConfirmed: !!action.date, ...(action.date ? { postponedUntil: null } : { time: null }) }), action.date ? `Cambié la fecha de «${task.title}» al ${longDay(action.date)}` : `Quité la fecha de «${task.title}»`, "Lo confirmaste.");
    case "archive": return done(update({ status: "archived" }, "archived"), `Archivé «${task.title}»`, "Confirmaste que ya no hacía falta. Puedes recuperarla en Tareas.");
    case "depend": return done(update({ dependsOn: { taskId: action.onId, confirmed: true } }), `«${task.title}» va después de «${snapshot.tasks[action.onId]!.title}»`, "Lo confirmaste.");
    case "merge": {
      const twin = snapshot.tasks[action.duplicateId]!;
      const kept: Task = { ...task, microactions: [...task.microactions, ...twin.microactions.filter((micro) => micro.doneAt)], actualMin: task.actualMin === null && twin.actualMin === null ? null : (task.actualMin ?? 0) + (twin.actualMin ?? 0) };
      return done({ tasks: { [task.id]: kept, [twin.id]: { ...twin, status: "archived" } } }, `Uní «${twin.title}» con «${task.title}»`, "Confirmaste que eran la misma.");
    }
  }
}

function create(action: Extract<Action, { type: "create" }>, snapshot: Snapshot, tools: Tools): Performed {
  const tasks: Record<string, Task> = {}, notes: Record<string, Note> = {}, projects: Record<string, Project> = {};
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
    const dependsOn = before && (draft.dependencyConfirmed || !action.reviewed) && before.type === "task" ? { taskId: realId(before)!, confirmed: action.reviewed && draft.dependencyConfirmed } : null;
    if (draft.type === "task" && existing) {
      const patch: Partial<Task> = { ...(draft.applyDate && draft.deadline ? { deadline: draft.deadline, deadlineConfirmed: true } : {}), ...(dependsOn ? { dependsOn } : {}) };
      if (Object.keys(patch).length) tasks[existing.id] = { ...existing, ...patch };
    } else if (draft.type === "task") {
      const learned = snapshot.memories[`duration:${draft.category}`];
      tasks[id] = buildTask(title, draft.category, {
        id, priority: draft.priority, deadline: draft.deadline, deadlineConfirmed: !!draft.deadline && (action.reviewed || !draft.dateGuessed), time: draft.deadline ? draft.time : null,
        estimateMin: learned?.status === "accepted" ? Number(learned.value) : draft.estimateMin, energy: draft.energy, startDifficulty: draft.startDifficulty, projectId: draft.projectId && snapshot.projects[draft.projectId] ? draft.projectId : null,
        microactions: draft.firstStep && !draft.time ? [{ id: tools.id(), ...draft.firstStep, doneAt: null }] : [], dependsOn,
        ...(action.done ? { status: "done", completedAt: tools.now.toISOString() } : {}),
      }, tools);
    } else if (draft.type === "project") projects[id] = { ...shared, name: title, status: "proposed", firstSteps: draft.projectSteps };
    else notes[id] = { ...shared, kind: draft.type, text: title, firstStep: draft.type === "intention" ? draft.firstStep?.title ?? null : null };
  }
  const count = Object.keys(tasks).length + Object.keys(notes).length + Object.keys(projects).length;
  const events = action.done ? mergeChanges(...Object.values(tasks).map((task) => ({ events: eventFor("task_done", task, tools) }))).events : eventFor("captured", null, tools);
  return { changes: { tasks, notes, projects, events }, summary: action.done ? `Apunté como hecho «${action.drafts[0]!.title}»` : `Guardé lo que me contaste (${count} ${count === 1 ? "elemento" : "elementos"})`, why: action.reviewed ? "Revisaste la lista y la guardaste." : "Me lo contaste en Desbloquear.", itemIds };
}

/** Several actions as one reversible change. */
export function performAll(actions: Action[], snapshot: Snapshot, tools: Tools): Performed {
  let working = snapshot;
  const results = actions.map((action) => { const result = perform(action, working, tools); working = overlay(working, result.changes); return result; });
  return { changes: mergeChanges(...results.map((result) => result.changes)), summary: results.map((result) => result.summary).join(". "), why: results[0]?.why ?? "", itemIds: results.flatMap((result) => result.itemIds) };
}

/** Before and after, in words, for a confirmation. */
export function describe(action: Action, snapshot: Snapshot): { title: string; before: string; after: string; accept: string } {
  const task = "taskId" in action ? snapshot.tasks[action.taskId] : undefined;
  const title = task?.title ?? "";
  const date = (value: string | null | undefined) => (value ? `${longDay(value)}${task?.time ? `, ${task.time}` : ""}` : "Sin fecha");
  switch (action.type) {
    case "postpone": case "deadline": return { title, before: date(task?.deadline), after: date(action.date), accept: action.date ? "Cambiar fecha" : "Quitar fecha" };
    case "archive": return { title, before: "Pendiente", after: "Archivada. Podrás recuperarla en Tareas", accept: "Archivar" };
    case "merge": return { title, before: `También tienes «${snapshot.tasks[action.duplicateId]?.title ?? ""}»`, after: "Se quedan en una sola, con lo ya hecho", accept: "Unirlas" };
    case "depend": return { title, before: "Se puede hacer cuando quieras", after: `Espera a que termines «${snapshot.tasks[action.onId]?.title ?? ""}»`, accept: "Sí, va después" };
    case "remember": return { title: "Una preferencia tuya", before: "No la tengo en cuenta", after: "La tengo en cuenta siempre. Puedes borrarla en Ajustes", accept: "Recordarlo" };
    default: return { title, before: "", after: "", accept: "Confirmar" };
  }
}

export const nextMonday = (today: string) => { const day = new Date(`${today}T00:00:00Z`).getUTCDay(); return addDays(today, ((8 - day) % 7) || 7); };
