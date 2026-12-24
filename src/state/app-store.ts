"use client";
import { create } from "zustand";
import { MAX_TEXT, normalize, OrganizeSchema, SmallerSchema, type Organized } from "@/ai/contract";
import { organizeLocally } from "@/ai/local-parser";
import { exampleData } from "@/data/example-data";
import { createBrowserStore, type DataStore } from "@/data/store";
import { applyChanges, undoChange, type ChangeEntry, type Changes } from "@/domain/changes";
import { addDays, dayOf, instantAt, nextWeekday } from "@/domain/dates";
import { needsUrgentHelp, URGENT_REPLY } from "@/domain/safety";
import { currentStep, estimate, guessCategory, insertStep, smallerStep } from "@/domain/steps";
import { capitalize, looksDuplicate } from "@/domain/text";
import { COLLECTIONS, emptySnapshot, type ActivityEvent, type Energy, type EventType, type ItemType, type Message, type Note, type Preferences, type Project, type Snapshot, type Task, type Tone } from "@/domain/types";

export type Delay = "later" | "tomorrow" | "week";
export interface Toast { id: string; text: string; undo: string | null }
export type Outcome = { ok: true } | { ok: false; message: string };

interface AppState {
  status: "loading" | "ready" | "failed";
  mode: "ai" | "demo";
  snapshot: Snapshot;
  log: ChangeEntry[];
  toast: Toast | null;
  thinking: boolean;
  skipped: ReadonlySet<string>;
  start(): Promise<void>;
  notify(text: string, undo?: string | null): void;
  dismissToast(): void;
  undo(id: string): void;
  unload(text: string): Promise<Outcome>;
  setEnergy(energy: Energy): void;
  setTone(tone: Tone): void;
  skip(taskId: string): void;
  clearSkipped(): void;
  makeSmaller(taskId: string): Promise<void>;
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
  deleteExamples(): void;
}

const PREFERENCES = "me";
const SKIPPED = "skipped-suggestions";
const uid = () => crypto.randomUUID();
let store: DataStore;

export const DEFAULT_PREFERENCES: Preferences = { id: PREFERENCES, rev: "", createdAt: "", example: false, tone: "adaptive", energy: "medium", seeded: false };
export const preferencesOf = (snapshot: Snapshot) => snapshot.preferences[PREFERENCES] ?? DEFAULT_PREFERENCES;

export type Item = { type: "task"; record: Task } | { type: "project"; record: Project } | { type: Note["kind"]; record: Note };
export function findItem(snapshot: Snapshot, id: string): Item | null {
  if (snapshot.tasks[id]) return { type: "task", record: snapshot.tasks[id] };
  if (snapshot.projects[id]) return { type: "project", record: snapshot.projects[id] };
  const note = snapshot.notes[id];
  return note ? { type: note.kind, record: note } : null;
}
const itemTitle = (item: Item) => (item.type === "task" ? item.record.title : item.type === "project" ? item.record.name : item.record.text);
const collectionOf = (type: ItemType) => (type === "task" ? "tasks" : type === "project" ? "projects" : "notes");

export const useApp = create<AppState>((set, get) => {
  const base = (example = false) => ({ id: uid(), rev: "", createdAt: new Date().toISOString(), example });

  function commit(changes: Changes, meta: { summary: string; why: string; actor?: ChangeEntry["actor"]; log?: boolean; toast?: string }): string {
    const id = uid();
    const result = applyChanges(get().snapshot, changes, { id, at: new Date().toISOString(), actor: meta.actor ?? "user", summary: meta.summary, why: meta.why });
    const logged = meta.log !== false;
    set((state) => ({ snapshot: result.snapshot, log: logged ? [result.entry, ...state.log] : state.log }));
    if (meta.toast) get().notify(meta.toast, id);
    persist(result.written, logged ? result.entry : undefined);
    return id;
  }
  function persist(changes: Changes, entry?: ChangeEntry) {
    store.save(changes, entry).catch(() => get().notify("No se ha podido guardar en este navegador. Puede que no quede espacio."));
  }
  function event(type: EventType, task: Task | null, minutes: number | null = null): Record<string, ActivityEvent> {
    const record: ActivityEvent = { ...base(task?.example), type, taskId: task?.id ?? null, category: task?.category ?? null, energy: preferencesOf(get().snapshot).energy, minutes };
    return { [record.id]: record };
  }
  function withTask(id: string, action: (task: Task) => void) {
    const task = get().snapshot.tasks[id];
    if (task) action(task);
  }
  const addMinutes = (task: Task, minutes: number | null) => (minutes === null ? task.actualMin : (task.actualMin ?? 0) + minutes);

  function newTask(title: string, over: Partial<Task> = {}): Task {
    const guess = estimate(title);
    return {
      ...base(), title, description: "", category: guessCategory(title), projectId: null, priority: 2, deadline: null, deadlineConfirmed: false, time: null,
      estimateMin: guess.minutes, actualMin: null, energy: guess.energy, startDifficulty: guess.difficulty, status: "open", postponedUntil: null,
      microactions: [{ id: uid(), title: guess.first.title, minutes: guess.first.minutes, doneAt: null }], dependsOn: null, completedAt: null, ...over,
    };
  }

  function say(role: Message["role"], text: string, source: Message["source"], extra: Partial<Message> = {}): Message {
    return { ...base(), role, text, source, itemIds: [], changeId: null, ...extra };
  }
  function saveMessages(...messages: Message[]) {
    // The reply is one millisecond later so the order survives a reload.
    messages.forEach((message, index) => { message.createdAt = new Date(Date.now() + index).toISOString(); });
    commit({ messages: Object.fromEntries(messages.map((message) => [message.id, message])) }, { summary: "", why: "", log: false });
  }

  function saveOrganized(text: string, organized: Organized, source: "ai" | "demo") {
    const { reply, items } = normalize(organized);
    const ids = items.map(uid);
    const tasks: Record<string, Task> = {}, notes: Record<string, Note> = {}, projects: Record<string, Project> = {};
    items.forEach((item, index) => {
      const id = ids[index]!;
      if (item.type === "task") {
        tasks[id] = newTask(item.title, {
          id, category: item.category, priority: item.priority as Task["priority"], deadline: item.deadline, deadlineConfirmed: !!item.deadline && item.deadline_explicit, time: item.time,
          estimateMin: item.estimate_min, energy: item.energy, startDifficulty: item.start_difficulty as Task["startDifficulty"],
          microactions: item.first_step && !item.time ? [{ id: uid(), title: item.first_step, minutes: item.first_step_min, doneAt: null }] : [],
          dependsOn: item.depends_on === null ? null : { taskId: ids[item.depends_on]!, confirmed: false },
        });
      } else if (item.type === "project") {
        projects[id] = { ...base(), id, name: item.title, status: "proposed", firstSteps: item.project_steps };
      } else {
        notes[id] = { ...base(), id, kind: item.type, text: item.title, firstStep: item.type === "intention" ? item.first_step : null };
      }
    });
    const changeId = ids.length
      ? commit({ tasks, notes, projects, events: event("captured", null) }, { actor: "assistant", summary: `Ordené lo que me contaste (${ids.length} ${ids.length === 1 ? "elemento" : "elementos"})`, why: "Me lo contaste en Desbloquear." })
      : null;
    saveMessages(say("user", text, "user"), say("assistant", reply, source, { itemIds: ids, changeId }));
  }

  return {
    status: "loading", mode: "demo", snapshot: emptySnapshot(), log: [], toast: null, thinking: false, skipped: new Set(),

    async start() {
      if (store) return;
      store = createBrowserStore();
      try {
        const loaded = await store.load();
        const skipped = new Set<string>(JSON.parse(sessionStorage.getItem(SKIPPED) ?? "[]"));
        set({ ...loaded, skipped, status: "ready" });
        if (!preferencesOf(loaded.snapshot).seeded) {
          commit({ ...exampleData(new Date()), preferences: { [PREFERENCES]: { ...DEFAULT_PREFERENCES, createdAt: new Date().toISOString(), seeded: true } } }, { summary: "", why: "", log: false });
        }
        store.onExternalChange(() => void store.load().then((fresh) => set(fresh)));
      } catch {
        set({ status: "failed" });
        return;
      }
      const response = await fetch("/api/assistant").then((reply) => reply.json()).catch(() => null);
      if (response?.mode === "ai") set({ mode: "ai" });
    },

    notify: (text, undo = null) => set({ toast: { id: uid(), text, undo } }),
    dismissToast: () => set({ toast: null }),

    undo(id) {
      const entry = get().log.find((item) => item.id === id);
      const result = entry && undoChange(get().snapshot, entry);
      if (!result) return get().notify("Esto ha cambiado después. Deshaz primero lo más reciente.");
      set((state) => ({ snapshot: result.snapshot, log: state.log.map((item) => (item.id === id ? result.entry : item)) }));
      persist(result.written, result.entry);
      get().notify("Hecho, como estaba antes.");
    },

    async unload(raw) {
      const text = raw.trim();
      if (!text) return { ok: false, message: "Escribe lo que tengas en la cabeza, aunque sea una palabra." };
      if (text.length > MAX_TEXT) return { ok: false, message: "Es mucho texto de una vez. Prueba a contármelo en dos partes." };
      const urgent = () => { saveMessages(say("user", text, "user"), say("assistant", URGENT_REPLY, "safety")); return { ok: true } as const; };
      if (needsUrgentHelp(text)) return urgent();
      const { tone, energy } = preferencesOf(get().snapshot);
      const today = dayOf(new Date());
      if (get().mode === "demo") { saveOrganized(text, organizeLocally(text, today, tone), "demo"); return { ok: true }; }
      set({ thinking: true });
      try {
        const response = await fetch("/api/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "organize", text, tone, energy, today }) });
        if (!response.ok) throw new Error();
        const organized = OrganizeSchema.parse(await response.json());
        if (organized.urgent_help) return urgent();
        saveOrganized(text, organized, "ai");
        return { ok: true };
      } catch {
        return { ok: false, message: "Ahora mismo no he podido ordenarlo. Tu texto sigue aquí: prueba otra vez cuando quieras." };
      } finally { set({ thinking: false }); }
    },

    setEnergy(energy) {
      const preferences = preferencesOf(get().snapshot);
      if (preferences.energy === energy) return;
      commit({ preferences: { [PREFERENCES]: { ...preferences, energy } }, events: Object.fromEntries(Object.entries(event("energy", null)).map(([id, record]) => [id, { ...record, energy }])) }, { summary: "", why: "", log: false });
    },
    setTone: (tone) => { commit({ preferences: { [PREFERENCES]: { ...preferencesOf(get().snapshot), tone } } }, { summary: "", why: "", log: false }); },

    skip(taskId) {
      const skipped = new Set([...get().skipped, taskId]);
      sessionStorage.setItem(SKIPPED, JSON.stringify([...skipped]));
      set({ skipped });
    },
    clearSkipped() { sessionStorage.removeItem(SKIPPED); set({ skipped: new Set() }); },

    async makeSmaller(taskId) {
      const task = get().snapshot.tasks[taskId];
      if (!task) return;
      const now = currentStep(task);
      let step = smallerStep(task);
      if (get().mode === "ai" && now.minutes > 1) {
        set({ thinking: true });
        try {
          const response = await fetch("/api/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "smaller", task: task.title, step: now.title, minutes: now.minutes }) });
          const answer = SmallerSchema.safeParse(response.ok ? await response.json() : null);
          if (answer.success && answer.data.title.trim() && answer.data.minutes >= 1 && answer.data.minutes < now.minutes) step = { title: answer.data.title.trim(), minutes: answer.data.minutes };
        } catch { /* The local step is good enough. */ } finally { set({ thinking: false }); }
      }
      const fresh = get().snapshot.tasks[taskId];
      if (!fresh || currentStep(fresh).title !== now.title) return;
      if (!step) return get().notify("Más pequeño ya no sé hacerlo. Con empezar, aunque sea un minuto, vale.");
      commit({ tasks: { [taskId]: insertStep(fresh, step, uid()) } }, { actor: "assistant", summary: `Hice más pequeño el primer paso de «${fresh.title}»`, why: "Me pediste algo más fácil de empezar.", toast: `Ahora son ${step.minutes} min.` });
    },

    begin: (taskId) => withTask(taskId, (task) => { commit({ events: event("started", task) }, { summary: "", why: "", log: false }); }),
    completeStep: (taskId, minutes) => withTask(taskId, (task) => {
      const { microId, title } = currentStep(task);
      if (!microId) return get().finish(taskId);
      const microactions = task.microactions.map((micro) => (micro.id === microId ? { ...micro, doneAt: new Date().toISOString() } : micro));
      commit({ tasks: { [taskId]: { ...task, microactions, actualMin: addMinutes(task, minutes) } }, events: event("micro_done", task, minutes) }, { summary: `Hiciste «${title}»`, why: "Marcaste el paso como hecho.", toast: "Paso apuntado." });
    }),
    enoughForToday: (taskId, minutes) => withTask(taskId, (task) => {
      commit({ tasks: { [taskId]: { ...task, actualMin: addMinutes(task, minutes), postponedUntil: instantAt(addDays(dayOf(new Date()), 1), 6) } }, events: event("partial", task, minutes) }, { summary: `Avanzaste en «${task.title}»`, why: "Dijiste que con eso te valía por hoy.", toast: "Avance apuntado." });
    }),
    finish: (taskId) => withTask(taskId, (task) => {
      commit({ tasks: { [taskId]: { ...task, status: "done", completedAt: new Date().toISOString() } }, events: event("task_done", task) }, { summary: `Terminaste «${task.title}»`, why: "La diste por terminada.", toast: "Tarea terminada." });
    }),
    postpone: (taskId, delay) => withTask(taskId, (task) => {
      const today = dayOf(new Date());
      const until = delay === "later" ? new Date(Date.now() + 3 * 3_600_000).toISOString() : instantAt(delay === "tomorrow" ? addDays(today, 1) : nextWeekday(today, 1), 6);
      const label = { later: "Te lo vuelvo a proponer en unas horas.", tomorrow: "Lo dejamos para mañana.", week: "Lo dejamos para la semana que viene." }[delay];
      commit({ tasks: { [taskId]: { ...task, postponedUntil: until } }, events: event("postponed", task) }, { summary: `Dejaste «${task.title}» para más adelante`, why: "Elegiste «Ahora no». La fecha límite no cambia.", toast: label });
    }),
    archive: (taskId) => withTask(taskId, (task) => {
      commit({ tasks: { [taskId]: { ...task, status: "archived" } }, events: event("archived", task) }, { summary: `Archivaste «${task.title}»`, why: "La descartaste. Puedes recuperarla en Tareas.", toast: "Archivada. Puedes recuperarla en Tareas." });
    }),
    restore: (taskId) => withTask(taskId, (task) => { commit({ tasks: { [taskId]: { ...task, status: "open", postponedUntil: null } } }, { summary: `Recuperaste «${task.title}»`, why: "La sacaste del archivo.", toast: "Recuperada." }); }),
    editTask: (taskId, patch, summary) => withTask(taskId, (task) => { commit({ tasks: { [taskId]: { ...task, ...patch } } }, { summary: `${summary} en «${task.title}»`, why: "Lo cambiaste tú." }); }),

    rename(itemId, value) {
      const item = findItem(get().snapshot, itemId);
      const title = value.trim();
      if (!item || !title || title === itemTitle(item)) return;
      const changes: Changes = item.type === "task" ? { tasks: { [itemId]: { ...item.record, title } } } : item.type === "project" ? { projects: { [itemId]: { ...item.record, name: title } } } : { notes: { [itemId]: { ...item.record, text: title } } };
      commit(changes, { summary: `Cambiaste el texto a «${title}»`, why: "Lo editaste tú." });
    },
    reclassify(itemId, type) {
      const item = findItem(get().snapshot, itemId);
      if (!item || item.type === type) return;
      const title = itemTitle(item);
      const shared = { id: itemId, createdAt: item.record.createdAt, example: item.record.example };
      const from = collectionOf(item.type), to = collectionOf(type);
      const firstStep = item.type === "intention" ? item.record.firstStep : null;
      const record = type === "task" ? newTask(capitalize(title), { ...shared, ...(firstStep ? { microactions: [{ id: uid(), title: firstStep, minutes: 3, doneAt: null }] } : {}) })
        : type === "project" ? { ...base(), ...shared, name: title, status: "proposed", firstSteps: ["Escribir qué tendría que pasar para darlo por hecho", "Apuntar los tres primeros pasos"] }
        : { ...base(), ...shared, kind: type, text: title, firstStep: null };
      const changes = (from === to ? { [to]: { [itemId]: record } } : { [from]: { [itemId]: null }, [to]: { [itemId]: record } }) as Changes;
      commit(changes, { summary: `Cambiaste el tipo de «${title}»`, why: "Lo reclasificaste tú.", toast: "Cambiado." });
    },
    removeItem(itemId) {
      const item = findItem(get().snapshot, itemId);
      if (!item) return;
      commit({ [collectionOf(item.type)]: { [itemId]: null } } as Changes, { summary: `Quitaste «${itemTitle(item)}»`, why: "Lo quitaste tú.", toast: "Quitado." });
    },
    acceptProject(projectId) {
      const project = get().snapshot.projects[projectId];
      if (!project) return;
      const tasks = Object.fromEntries(project.firstSteps.map((title) => newTask(title, { projectId, example: project.example })).map((task) => [task.id, task]));
      commit({ projects: { [projectId]: { ...project, status: "active" } }, tasks }, { summary: `Creaste el proyecto «${project.name}»`, why: "Aceptaste la propuesta.", toast: "Proyecto creado con sus primeras tareas." });
    },
    deleteExamples() {
      const { snapshot } = get();
      const changes = Object.fromEntries(COLLECTIONS.map((name) => [name, Object.fromEntries(Object.values(snapshot[name]).filter((record) => record.example).map((record) => [record.id, null]))])) as Changes;
      commit(changes, { summary: "Borraste los datos de ejemplo", why: "Lo pediste tú.", toast: "Datos de ejemplo borrados." });
    },
  };
});

export function duplicateOf(snapshot: Snapshot, task: Task): Task | null {
  return Object.values(snapshot.tasks).find((other) => other.id !== task.id && other.status === "open" && !other.example && (other.createdAt < task.createdAt || (other.createdAt === task.createdAt && other.id < task.id)) && looksDuplicate(other.title, task.title)) ?? null;
}
export const hasExamples = (snapshot: Snapshot) => COLLECTIONS.some((name) => Object.values(snapshot[name]).some((record) => record.example));
