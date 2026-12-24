"use client";
import { create } from "zustand";
import { askAssistant } from "@/ai/client";
import { MAX_TEXT, normalizeSteps, normalizeUnderstood, SmallerSchema, StepsSchema, UnderstoodSchema, type Understood } from "@/ai/contract";
import { understandLocally } from "@/ai/local-understanding";
import { exampleData } from "@/data/example-data";
import { createBrowserStore, type DataStore } from "@/data/store";
import { base as newRecord, buildTask, eventFor, nextMonday, perform, performAll, permissionOf, problemWith, type Tools } from "@/domain/actions";
import { applyChanges, mergeChanges, undoChange, type ChangeEntry, type Changes } from "@/domain/changes";
import { converse, isReturning, nextBlock, relatedTasks, resolveIntent, type Context } from "@/domain/converse";
import { addDays, dayOf, instantAt } from "@/domain/dates";
import type { Obstacle, Situation } from "@/domain/next-move";
import { memoryText, type Pattern } from "@/domain/patterns";
import { needsUrgentHelp, URGENT_REPLY } from "@/domain/safety";
import { currentStep, decomposeLocally, guessCategory, insertStep, shorterStep, smallerStep } from "@/domain/steps";
import { capitalize, looksDuplicate } from "@/domain/text";
import { COLLECTIONS, emptySnapshot, type Action, type Block, type DraftItem, type Effect, type Energy, type EventType, type ItemType, type Memory, type Message, type Microaction, type Note, type Option, type Preferences, type Project, type Snapshot, type Task, type Tone } from "@/domain/types";

export type Delay = "later" | "tomorrow" | "week";
export type Decision = "keep" | "later" | "smaller" | "drop";
export interface Toast { id: string; text: string; undo: string | null }
export type Outcome = { ok: true } | { ok: false; message: string; canGoOffline?: boolean };

interface AppState {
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
  // Hard days and returns
  applyRescue(decisions: Record<string, Decision>): void;
  endReturn(): void;
  deleteExamples(): void;
}

const PREFERENCES = "me";
const SKIPPED = "skipped-suggestions";
const uid = () => crypto.randomUUID();
let store: DataStore;
let request: AbortController | null = null;

const DEFAULT_PREFERENCES: Preferences = { id: PREFERENCES, rev: "", createdAt: "", example: false, tone: "adaptive", energy: "medium", seeded: false, lastActiveDay: null, detectPatterns: true };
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
const itemTitle = (item: Item) => (item.type === "task" ? item.record.title : item.type === "project" ? item.record.name : item.record.text);
const collectionOf = (type: ItemType) => (type === "task" ? "tasks" : type === "project" ? "projects" : "notes");

/** Everything the engine needs besides tasks: what is true now and what the user lets it use. */
export function situationOf(state: Pick<AppState, "snapshot" | "situation">): Situation {
  const memories = Object.values(state.snapshot.memories);
  const daypart = state.snapshot.memories.daypart;
  return { ...state.situation, ignored: new Set(memories.filter((memory) => memory.status === "dismissed").map((memory) => memory.id)), bestDayPart: daypart?.status === "accepted" ? (daypart.value as Situation["bestDayPart"]) : null };
}

export const useApp = create<AppState>((set, get) => {
  const tools = (): Tools => ({ id: uid, now: new Date(), energy: preferencesOf(get().snapshot).energy });
  const base = (example = false) => newRecord(tools(), example);
  const SILENT = { summary: "", why: "", log: false };

  function commit(changes: Changes, meta: { summary: string; why: string; actor?: ChangeEntry["actor"]; log?: boolean; toast?: string; id?: string }): string {
    const id = meta.id ?? uid();
    const result = applyChanges(get().snapshot, changes, { id, at: new Date().toISOString(), actor: meta.actor ?? "user", summary: meta.summary, why: meta.why });
    const logged = meta.log !== false;
    set((state) => ({ snapshot: result.snapshot, log: logged ? [result.entry, ...state.log] : state.log }));
    if (meta.toast) get().notify(meta.toast, id);
    persist(result.written, logged ? [result.entry] : undefined);
    return id;
  }
  function persist(changes: Changes, entries?: ChangeEntry[]) {
    store.save(changes, entries).catch(() => get().notify("No se ha podido guardar en este navegador. Puede que no quede espacio."));
  }
  const event = (type: EventType, task: Task | null, minutes: number | null = null) => eventFor(type, task, tools(), minutes);
  function withTask(id: string, action: (task: Task) => void) {
    const task = get().snapshot.tasks[id];
    if (task) action(task);
  }
  const addMinutes = (task: Task, minutes: number | null) => (minutes === null ? task.actualMin : (task.actualMin ?? 0) + minutes);
  const newTask = (title: string, over: Partial<Task> = {}) => buildTask(title, guessCategory(title), over, tools());
  function savePreferences(patch: Partial<Preferences>, events?: Changes["events"]) {
    commit({ preferences: { [PREFERENCES]: { ...preferencesOf(get().snapshot), ...patch } }, ...(events ? { events } : {}) }, SILENT);
  }

  // --- Conversation -------------------------------------------------------
  const tone = () => get().sessionTone ?? preferencesOf(get().snapshot).tone;
  const context = (refs: ReadonlyMap<string, string> = new Map(), source: Context["source"] = "demo"): Context => ({ snapshot: get().snapshot, tone: tone(), now: new Date(), refs, source, rescueOffered: get().rescueOffered, newId: uid });

  /** Adds messages at the end, always later than the last one so the order survives a reload. */
  function addMessages(...messages: Partial<Message>[]) {
    const last = conversationOf(get().snapshot).at(-1);
    const start = Math.max(Date.now(), last ? Date.parse(last.createdAt) + 1 : 0);
    const records = messages.map((message, index): Message => ({ ...base(), role: "assistant", text: "", source: get().mode, itemIds: [], changeId: null, block: null, queue: [], suggestions: [], taskId: null, ...message, createdAt: new Date(start + index).toISOString() }));
    commit({ messages: Object.fromEntries(records.map((record) => [record.id, record])) }, SILENT);
  }
  /** Says something. When it leaves nothing to answer, the next waiting block takes its place. */
  function post(text: string, extra: Partial<Message> = {}) {
    let { block = null, queue = [] } = extra;
    if (!block && queue.length) { const [first, ...rest] = queue; text = `${text} ${first!.text}`.trim(); block = first!.block; queue = rest; }
    addMessages({ ...extra, text, block, queue });
  }
  function patchMessage(id: string, patch: Partial<Message>): Changes {
    const message = get().snapshot.messages[id];
    return message ? { messages: { [id]: { ...message, ...patch } } } : {};
  }
  const closed = (block: Block, status: "done" | "dismissed") => ({ ...block, status }) as Block;
  const urgent = (text: string) => addMessages({ role: "user", source: "user", text }, { text: URGENT_REPLY, source: "safety" });

  /** Applies what the permission layer allows directly. The rest never gets here. */
  function applyDirect(actions: Action[]): { changeId: string | null; itemIds: string[] } {
    const { snapshot } = get();
    const allowed = actions.filter((action) => permissionOf(action, snapshot) === "direct" && !problemWith(action, snapshot, new Date()));
    if (!allowed.length) return { changeId: null, itemIds: [] };
    const result = performAll(allowed, snapshot, tools());
    return { changeId: commit(result.changes, { ...result, actor: "assistant" }), itemIds: allowed.some((action) => action.type === "create") ? result.itemIds : [] };
  }

  async function takeTurn(text: string, understood: Understood, refs: ReadonlyMap<string, string>, source: Context["source"]) {
    if (understood.urgent_help) return urgent(text);
    if (understood.energy_request) get().setEnergy(understood.energy_request);
    const turn = converse(understood, context(refs, source));
    if (understood.tone_request) set({ sessionTone: understood.tone_request });
    if (understood.emotion === "overwhelmed" || understood.emotion === "stuck") set((state) => ({ situation: { ...state.situation, obstacle: "motivation" } }));
    if (turn.suggestions.some((item) => item.effect.do === "go" && item.effect.href === "/rescate")) set({ rescueOffered: true });
    const applied = applyDirect(turn.actions);
    addMessages({ role: "user", source: "user", text }, ...(turn.reply || turn.block ? [{ text: turn.reply, source, ...applied, block: turn.block, queue: turn.queue, suggestions: turn.suggestions, taskId: turn.taskId }] : []));
    for (const taskId of turn.decompose) await splitTask(taskId, true);
  }

  async function splitTask(taskId: string, talk: boolean) {
    const task = get().snapshot.tasks[taskId];
    if (!task) return;
    let steps = decomposeLocally(task.title);
    if (get().mode === "ai") {
      set({ thinking: true });
      try { const answer = normalizeSteps((await askAssistant({ action: "decompose", task: task.title }, StepsSchema)).steps); if (answer.length >= 2) steps = answer; }
      catch { get().notify("La IA no responde ahora. He usado una división sencilla."); }
      finally { set({ thinking: false }); }
    }
    const action: Action = { type: "steps", taskId, steps };
    const problem = problemWith(action, get().snapshot, new Date());
    if (problem) return talk ? post(problem) : get().notify(problem);
    const result = perform(action, get().snapshot, tools());
    const changeId = commit(result.changes, { ...result, actor: "assistant", ...(talk ? {} : { toast: "Dividida en pasos." }) });
    if (!talk) return;
    const levels = steps.every((step) => step.level);
    post(levels ? `«${task.title}» tiene tres versiones. Con cualquiera de ellas, el día ya cuenta.` : `He dividido «${task.title}» en pasos sueltos. Cambia lo que quieras.`, { block: { type: "steps", taskId, status: "open" }, changeId, taskId, suggestions: [{ label: "Empezar por aquí", effect: { do: "next" } }] });
    set((state) => ({ situation: { ...state.situation, lastTaskId: taskId } }));
  }

  async function run(effect: Effect, queue: Message["queue"]): Promise<string | null> {
    switch (effect.do) {
      case "go": return effect.href;
      case "reply": post(effect.text, { queue }); return null;
      case "next": post(effect.reply ?? "Yo seguiría por aquí.", { block: nextBlock(), queue }); return null;
      case "tone": get().setTone(effect.tone); post("Hecho. Puedes cambiarlo en Ajustes.", { queue }); return null;
      case "smaller": await get().makeSmaller(effect.taskId); post("Más pequeño, así:", { block: nextBlock(effect.taskId), taskId: effect.taskId, queue }); return null;
      case "decompose": await splitTask(effect.taskId, true); return null;
      case "act": {
        const problem = problemWith(effect.action, get().snapshot, new Date());
        if (problem) { post(problem, { queue }); return null; }
        const result = perform(effect.action, get().snapshot, tools());
        const changeId = commit(result.changes, { ...result, actor: "assistant" });
        post(effect.reply, { changeId, itemIds: effect.action.type === "create" && !effect.action.done ? result.itemIds : [], block: effect.next ? nextBlock() : null, queue });
        return null;
      }
      case "intent": {
        if (effect.intent === "decompose") { await splitTask(effect.taskId, true); return null; }
        const result = resolveIntent(effect.intent, effect.taskId, { date: effect.date }, context());
        const applied = result.action ? applyDirect([result.action]) : {};
        post(result.text, { ...applied, block: result.block, taskId: effect.taskId, queue });
        return null;
      }
    }
  }

  return {
    status: "loading", mode: "demo", snapshot: emptySnapshot(), log: [], toast: null, thinking: false,
    skipped: new Set(), rejections: 0, situation: {}, sessionTone: null, rescueOffered: false, returning: false,

    async start() {
      if (store) return;
      store = createBrowserStore();
      try {
        const loaded = await store.load();
        const skipped = new Set<string>(JSON.parse(sessionStorage.getItem(SKIPPED) ?? "[]"));
        set({ ...loaded, skipped });
        if (!preferencesOf(loaded.snapshot).seeded) {
          commit({ ...exampleData(new Date()), preferences: { [PREFERENCES]: { ...DEFAULT_PREFERENCES, createdAt: new Date().toISOString(), seeded: true } } }, SILENT);
        }
        checkReturn();
        set({ status: "ready" });
        store.onExternalChange(() => void store.load().then((fresh) => set(fresh)).catch(() => {}));
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkReturn(); });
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
      persist(result.written, [result.entry]);
      get().notify("Hecho, como estaba antes.");
    },

    async send(raw, offline = false) {
      const text = raw.trim();
      if (!text) return { ok: false, message: "Escribe lo que tengas en la cabeza, aunque sea una palabra." };
      if (text.length > MAX_TEXT) return { ok: false, message: "Es mucho texto de una vez. Prueba a contármelo en dos partes." };
      if (needsUrgentHelp(text)) { urgent(text); return { ok: true }; }
      const { snapshot, mode } = get();
      const today = dayOf(new Date());
      const messages = conversationOf(snapshot);
      const focus = messages.findLast((message) => message.taskId)?.taskId ?? get().situation.lastTaskId ?? null;
      const focusId = focus && snapshot.tasks[focus]?.status === "open" ? focus : null;
      if (mode === "demo" || offline) {
        const open = Object.values(snapshot.tasks).filter((task) => task.status === "open");
        await takeTurn(text, understandLocally({ text, today, focus: focusId, tasks: open.map(({ id, title }) => ({ ref: id, title })) }), new Map(open.map(({ id }) => [id, id])), "demo");
        return { ok: true };
      }
      const controller = new AbortController();
      request = controller;
      set({ thinking: true });
      try {
        const related = relatedTasks(text, snapshot, focusId, new Date());
        const refs = new Map(related.map((task, index) => [`t${index + 1}`, task.id]));
        const understood = normalizeUnderstood(await askAssistant({
          action: "converse", text, tone: tone(), energy: preferencesOf(snapshot).energy, today,
          turns: messages.filter((message) => message.source !== "safety" && message.text).slice(-4).map(({ role, text: said }) => ({ role, text: said })),
          tasks: related.map((task, index) => ({ ref: `t${index + 1}`, title: task.title, deadline: task.deadline, time: task.time, started: task.microactions.some((micro) => micro.doneAt) })),
          preferences: Object.values(snapshot.memories).filter((memory) => memory.status === "accepted").map((memory) => memoryText(memory.id, memory.value).text),
        }, UnderstoodSchema, controller.signal), new Set(refs.keys()));
        if (controller.signal.aborted) return { ok: false, message: "" };
        set({ thinking: false });
        await takeTurn(text, understood, refs, "ai");
        return { ok: true };
      } catch {
        return controller.signal.aborted ? { ok: false, message: "" } : { ok: false, canGoOffline: true, message: "La IA no responde ahora mismo. Tu texto sigue aquí y el resto de la app funciona igual." };
      } finally { if (request === controller) { request = null; set({ thinking: false }); } }
    },
    cancel: () => request?.abort(),

    async choose(messageId, option, fromSuggestion = false) {
      const message = get().snapshot.messages[messageId];
      if (!message) return null;
      if (option.effect.do === "go") return option.effect.href;
      if (fromSuggestion) { commit(patchMessage(messageId, { suggestions: [] }), SILENT); return run(option.effect, []); }
      if (message.block?.type !== "choice" || message.block.status !== "open") return null;
      commit(patchMessage(messageId, { block: { ...message.block, status: "done", chosen: option.label }, queue: [], suggestions: [] }), SILENT);
      return run(option.effect, message.queue);
    },
    answerConfirm(messageId, accept, date) {
      const message = get().snapshot.messages[messageId];
      const block = message?.block;
      if (!message || block?.type !== "confirm" || block.status !== "open") return;
      if (!accept) {
        commit(patchMessage(messageId, { block: closed(block, "dismissed"), queue: [] }), SILENT);
        return post("Vale, lo dejo como está.", { queue: message.queue });
      }
      const action = date && (block.action.type === "deadline" || block.action.type === "postpone") ? { ...block.action, date } : block.action;
      const problem = problemWith(action, get().snapshot, new Date());
      if (problem) return get().notify(problem);
      const current = "taskId" in action ? get().snapshot.tasks[action.taskId]!.rev : "";
      if (current !== block.rev) {
        commit(patchMessage(messageId, { block: { ...block, action, rev: current } }), SILENT);
        return get().notify("La tarea ha cambiado mientras tanto. Míralo y confirma otra vez.");
      }
      const result = perform(action, get().snapshot, tools());
      const changeId = commit(mergeChanges(result.changes, patchMessage(messageId, { block: closed({ ...block, action }, "done"), queue: [] })), { ...result, actor: "assistant" });
      post("Hecho.", { changeId, queue: message.queue, taskId: "taskId" in action ? action.taskId : null });
    },
    updateReview(messageId, items) {
      const block = get().snapshot.messages[messageId]?.block;
      if (block?.type === "review" && block.status === "open") commit(patchMessage(messageId, { block: { ...block, items } }), SILENT);
    },
    saveReview(messageId) {
      const message = get().snapshot.messages[messageId];
      const block = message?.block;
      if (!message || block?.type !== "review" || block.status !== "open") return;
      const drafts = block.items.filter((item) => item.title.trim());
      const action: Action = { type: "create", drafts, reviewed: true };
      const problem = problemWith(action, get().snapshot, new Date());
      if (problem) return get().notify(problem);
      const result = perform(action, get().snapshot, tools());
      // Saving and closing the list are one change, so undoing it brings the list back.
      const id = uid();
      commit(mergeChanges(result.changes, patchMessage(messageId, { block: { ...block, items: drafts, status: "done" }, queue: [] })), { ...result, id, actor: "assistant" });
      const actionable = drafts.some((draft) => draft.type === "task");
      post(actionable ? "Guardado. De todo eso, ahora solo esto:" : "Guardado.", { changeId: id, block: actionable && !message.queue.length ? nextBlock() : null, queue: message.queue });
    },
    dismissReview(messageId) {
      const message = get().snapshot.messages[messageId];
      if (message?.block?.type !== "review") return;
      commit(patchMessage(messageId, { block: closed(message.block, "dismissed"), queue: [] }), { summary: "Descartaste una lista sin guardar", why: "Lo pediste tú.", toast: "Lista descartada." });
      if (message.queue.length) post("", { queue: message.queue });
    },
    discuss: (taskId, about) => withTask(taskId, (task) => {
      if (about === "obstacle") { const { text, block } = resolveIntent("obstacle", taskId, { date: null }, context()); return post(text, { block, taskId }); }
      post(`¿Qué hacemos con «${task.title}»?`, { taskId, block: { type: "choice", status: "open", chosen: null, options: [
        { label: "Dejarla para otro día", effect: { do: "intent", intent: "change_date", taskId, date: null } }, { label: "Dividirla en pasos", effect: { do: "decompose", taskId } },
        { label: "Ya no hace falta", effect: { do: "intent", intent: "archive", taskId, date: null } }, { label: "Hacer otra cosa", effect: { do: "next" } }] } });
    }),
    deleteHistory() {
      const { snapshot, log } = get();
      // The change log keeps copies of edited messages: they go too.
      const entries = log.filter((entry) => entry.before.messages).map((entry) => ({ ...entry, before: { ...entry.before, messages: undefined } }));
      for (const entry of entries) delete entry.before.messages;
      const clean = new Map(entries.map((entry) => [entry.id, entry]));
      const changes: Changes = { messages: Object.fromEntries(Object.keys(snapshot.messages).map((id) => [id, null])) };
      set({ snapshot: { ...snapshot, messages: {} }, log: log.map((entry) => clean.get(entry.id) ?? entry) });
      persist(changes, entries);
      get().notify("Conversación borrada. Tus tareas siguen igual.");
    },

    setEnergy(energy) {
      if (preferencesOf(get().snapshot).energy === energy) return;
      savePreferences({ energy }, Object.fromEntries(Object.entries(event("energy", null)).map(([id, record]) => [id, { ...record, energy }])));
      set({ rejections: 0 });
    },
    setTone(next) { savePreferences({ tone: next }); set({ sessionTone: null }); },
    setDetectPatterns: (detectPatterns) => savePreferences({ detectPatterns }),
    acceptPattern(pattern) {
      const memory: Memory = { ...base(), id: pattern.key, status: "accepted", source: "pattern", value: pattern.value };
      commit({ memories: { [pattern.key]: memory } }, { summary: `Me dijiste que recuerde: ${memoryText(pattern.key, pattern.value).text}`, why: "Lo aceptaste en Ajustes.", toast: "Lo tendré en cuenta." });
    },
    editMemory(key, value) {
      const memory = get().snapshot.memories[key];
      if (memory) commit({ memories: { [key]: { ...memory, value } } }, { summary: `Corregiste lo que recuerdo: ${memoryText(key, value).text}`, why: "Lo cambiaste tú." });
    },
    forget(key) {
      const memory: Memory = { ...base(), id: key, status: "dismissed", source: "pattern", value: null };
      commit({ memories: { [key]: memory } }, { summary: "Me pediste olvidar algo", why: "No volveré a preguntarte por ello.", toast: "Olvidado." });
    },

    skip(taskId) {
      const skipped = new Set([...get().skipped, taskId]);
      sessionStorage.setItem(SKIPPED, JSON.stringify([...skipped]));
      set((state) => ({ skipped, rejections: state.rejections + 1 }));
    },
    clearSkipped() { sessionStorage.removeItem(SKIPPED); set({ skipped: new Set(), rejections: 0, situation: {} }); },
    answerObstacle: (obstacle) => set((state) => ({ rejections: 0, situation: { ...state.situation, obstacle } })),

    async makeSmaller(taskId) {
      const task = get().snapshot.tasks[taskId];
      if (!task) return;
      const now = currentStep(task);
      let step = smallerStep(task) ?? (now.minutes >= 4 ? shorterStep(now) : null);
      if (get().mode === "ai" && now.minutes > 1) {
        set({ thinking: true });
        try {
          const answer = await askAssistant({ action: "smaller", task: task.title, step: now.title, minutes: now.minutes }, SmallerSchema);
          if (answer.title.trim() && answer.minutes >= 1 && answer.minutes < now.minutes) step = { title: answer.title.trim(), minutes: answer.minutes };
        } catch { /* The local step is good enough. */ } finally { set({ thinking: false }); }
      }
      const fresh = get().snapshot.tasks[taskId];
      if (!fresh || currentStep(fresh).title !== now.title) return;
      if (!step) return get().notify("Más pequeño ya no sé hacerlo. Con empezar, aunque sea un minuto, vale.");
      commit({ tasks: { [taskId]: insertStep(fresh, step, uid()) } }, { actor: "assistant", summary: `Hice más pequeño el primer paso de «${fresh.title}»`, why: "Me pediste algo más fácil de empezar.", toast: `Ahora son ${step.minutes} min.` });
    },
    split: (taskId) => splitTask(taskId, false),
    editSteps: (taskId, microactions, summary) => withTask(taskId, (task) => { commit({ tasks: { [taskId]: { ...task, microactions } } }, { summary: `${summary} en «${task.title}»`, why: "Lo cambiaste tú." }); }),
    shortenStep: (taskId, stepId) => withTask(taskId, (task) => {
      const index = task.microactions.findIndex((micro) => micro.id === stepId);
      const step = task.microactions[index] && shorterStep(task.microactions[index]);
      if (!step) return get().notify("Este paso ya es lo más pequeño que sé hacerlo.");
      commit({ tasks: { [taskId]: { ...task, microactions: task.microactions.toSpliced(index, 0, { id: uid(), ...step, doneAt: null }) } } }, { actor: "assistant", summary: `Añadí un paso más corto en «${task.title}»`, why: "Me pediste algo más fácil.", toast: `Añadido un paso de ${step.minutes} min.` });
    }),

    begin: (taskId) => withTask(taskId, (task) => { commit({ events: event("started", task) }, SILENT); set({ rejections: 0, situation: { lastTaskId: taskId } }); }),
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
      const until = delay === "later" ? new Date(Date.now() + 3 * 3_600_000).toISOString() : instantAt(delay === "tomorrow" ? addDays(today, 1) : nextMonday(today), 6);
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

    applyRescue(decisions) {
      const { snapshot } = get();
      const today = dayOf(new Date());
      const changes: Changes[] = [];
      const count = { later: 0, smaller: 0, drop: 0, keep: 0 };
      for (const [id, decision] of Object.entries(decisions)) {
        const task = snapshot.tasks[id];
        if (!task || task.status !== "open") continue;
        const step = decision === "smaller" ? smallerStep(task) ?? shorterStep(currentStep(task)) : null;
        const next = decision === "later" ? { ...task, postponedUntil: instantAt(nextMonday(today), 6) } : decision === "drop" ? { ...task, status: "archived" as const } : step ? insertStep(task, step, uid()) : null;
        if (!next) continue;
        count[decision]++;
        changes.push({ tasks: { [id]: next }, ...(decision === "later" ? { events: event("postponed", task) } : decision === "drop" ? { events: event("archived", task) } : {}) });
      }
      const words = [count.later && `${count.later} para más adelante`, count.smaller && `${count.smaller} más pequeñas`, count.drop && `${count.drop} archivadas`].filter(Boolean).join(", ");
      if (changes.length) commit(mergeChanges(...changes), { summary: `Repasaste lo pendiente: ${words}`, why: "Lo decidiste en el repaso.", toast: "Hecho. Todo se puede deshacer." });
      set((state) => ({ rejections: 0, situation: { ...state.situation, obstacle: "motivation" } }));
    },
    endReturn() { set({ returning: false }); savePreferences({ lastActiveDay: dayOf(new Date()) }); },

    deleteExamples() {
      const { snapshot } = get();
      const changes = Object.fromEntries(COLLECTIONS.map((name) => [name, Object.fromEntries(Object.values(snapshot[name]).filter((record) => record.example).map((record) => [record.id, null]))])) as Changes;
      commit(changes, { summary: "Borraste los datos de ejemplo", why: "Lo pediste tú.", toast: "Datos de ejemplo borrados." });
    },
  };

  /** Notices a return after a break. The last active day moves on only when there is none to show. */
  function checkReturn() {
    const { snapshot } = get();
    const { lastActiveDay, createdAt } = preferencesOf(snapshot);
    const today = dayOf(new Date());
    // Data from before this field existed: the latest thing the user did.
    const lastEvent = Object.values(snapshot.events).filter((item) => !item.example).map((item) => item.createdAt).sort().at(-1) ?? createdAt;
    if (isReturning(lastActiveDay ?? (lastEvent ? dayOf(new Date(lastEvent)) : null), today)) set({ returning: true });
    else if (lastActiveDay !== today) savePreferences({ lastActiveDay: today });
  }
});

export function duplicateOf(snapshot: Snapshot, task: Task): Task | null {
  return Object.values(snapshot.tasks).find((other) => other.id !== task.id && other.status === "open" && !other.example && (other.createdAt < task.createdAt || (other.createdAt === task.createdAt && other.id < task.id)) && looksDuplicate(other.title, task.title)) ?? null;
}
export const hasExamples = (snapshot: Snapshot) => COLLECTIONS.some((name) => Object.values(snapshot[name]).some((record) => record.example));
