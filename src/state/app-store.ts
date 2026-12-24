"use client";
import { create } from "zustand";
import { readCopy, writeCopy } from "@/data/backup";
import { exampleData } from "@/data/example-data";
import { createBrowserStore, type DataStore } from "@/data/store";
import { base as newRecord, buildTask, eventFor, type Tools } from "@/domain/actions";
import { applyChanges, undoChange, type ChangeEntry, type Changes } from "@/domain/changes";
import { isReturning } from "@/domain/converse";
import { dayOf } from "@/domain/dates";
import { withRelations } from "@/domain/relations";
import { guessCategory } from "@/domain/steps";
import { COLLECTIONS, emptySnapshot, type EventType, type Preferences, type Task } from "@/domain/types";
import { conversationSlice } from "./conversation";
import { habitsSlice } from "./habits";
import { planningSlice } from "./planning";
import { preferencesSlice, SKIPPED } from "./preferences";
import { projectsSlice } from "./projects";
import { DEFAULT_PREFERENCES, PREFERENCES, preferencesOf } from "./selectors";
import { tasksSlice } from "./tasks";
import { SILENT, type AppState, type Core, type Meta } from "./types";

export * from "./selectors";
export type { Decision, Delay, NewTask, Outcome, Scope, Toast, When } from "./types";

const uid = () => crypto.randomUUID();
let store: DataStore;

export const useApp = create<AppState>((set, get) => {
  const tools = (): Tools => ({ id: uid, now: new Date(), energy: preferencesOf(get().snapshot).energy });
  const base = (example = false) => newRecord(tools(), example);

  function commit(changes: Changes, meta: Meta): string {
    const id = meta.id ?? uid();
    const result = applyChanges(get().snapshot, withRelations(get().snapshot, changes), { id, at: new Date().toISOString(), actor: meta.actor ?? "user", summary: meta.summary, why: meta.why });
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
  const newTask = (title: string, over: Partial<Task> = {}) => buildTask(title, guessCategory(title), over, tools());
  function savePreferences(patch: Partial<Preferences>, events?: Changes["events"]) {
    commit({ preferences: { [PREFERENCES]: { ...preferencesOf(get().snapshot), ...patch } }, ...(events ? { events } : {}) }, SILENT);
  }
  const core: Core = { set, get, uid, store: () => store, tools, base, commit, persist, event, withTask, newTask, savePreferences };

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

    ...conversationSlice(core),
    ...preferencesSlice(core),
    ...tasksSlice(core),
    ...projectsSlice(core),
    ...planningSlice(core),
    ...habitsSlice(core),

    endReturn() { set({ returning: false }); savePreferences({ lastActiveDay: dayOf(new Date()) }); },

    deleteExamples() {
      const { snapshot } = get();
      const changes = Object.fromEntries(COLLECTIONS.map((name) => [name, Object.fromEntries(Object.values(snapshot[name]).filter((record) => record.example).map((record) => [record.id, null]))])) as Changes;
      commit(changes, { summary: "Borraste los datos de ejemplo", why: "Lo pediste tú.", toast: "Datos de ejemplo borrados." });
    },
    exportCopy: () => writeCopy(get().snapshot, new Date()),
    async importCopy(text) {
      const snapshot = readCopy(text);
      if (!snapshot) { get().notify("Ese archivo no es una copia de Nexto, o está dañado. No he cambiado nada."); return false; }
      try { await store.replace(snapshot); } catch { get().notify("No se ha podido guardar la copia. Tus datos siguen como estaban."); return false; }
      sessionStorage.removeItem(SKIPPED);
      set({ snapshot, log: [], skipped: new Set(), rejections: 0, situation: {} });
      get().notify("Copia recuperada.");
      return true;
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
