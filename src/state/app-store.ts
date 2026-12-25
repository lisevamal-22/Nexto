"use client";
import { create } from "zustand";
import { readCopy, writeCopy } from "@/data/backup";
import { exampleData } from "@/data/example-data";
import { createBrowserStore, type DataStore } from "@/data/store";
import { base as newRecord, buildTask, eventFor, type Tools } from "@/domain/actions";
import { applyChanges, undoChange, type ChangeEntry, type Changes } from "@/domain/changes";
import { isReturning } from "@/domain/converse";
import { achievementOf } from "@/domain/achievements";
import { dayOf, setFormats, setZones } from "@/domain/dates";
import { keepLook } from "@/domain/look";
import { awardNotice } from "@/domain/notices";
import { achievementId, LEVELS, levelId } from "@/domain/recognition";
import { withRelations } from "@/domain/relations";
import { earned, pointsOf, rewardPast, rewardText, type Won } from "@/domain/rewards";
import { isSensitive } from "@/domain/safety";
import { lowerFirst } from "@/domain/text";
import { guessCategory } from "@/domain/steps";
import { COLLECTIONS, emptySnapshot, type EventType, type Preferences, type Task } from "@/domain/types";
import { analysisSlice } from "./analysis";
import { companionSlice } from "./companion";
import { conversationSlice } from "./conversation";
import { habitsSlice } from "./habits";
import { planningSlice } from "./planning";
import { noticesSlice } from "./notices";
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
  const tools = (): Tools => ({ id: uid, now: new Date(), energy: preferencesOf(get().snapshot).energy, defaultMinutes: preferencesOf(get().snapshot).defaultMinutes });
  const base = (example = false) => newRecord(tools(), example);

  function commit(changes: Changes, meta: Meta): string {
    const id = meta.id ?? uid();
    const before = get().snapshot, complete = withRelations(before, changes);
    const result = applyChanges(before, complete, { id, at: new Date().toISOString(), actor: meta.actor ?? "user", summary: meta.summary, why: meta.why });
    const logged = meta.log !== false;
    set((state) => ({ snapshot: result.snapshot, log: logged ? [result.entry, ...state.log] : state.log }));
    recognize(earned(before, complete), meta, logged ? id : null);
    persist(result.written, logged ? [result.entry] : undefined);
    return id;
  }
  /** Says what a change has meant, all in one message: the figure in the toast, or a small panel for the big things. */
  function recognize(won: Won, meta: Meta, id: string | null) {
    const { snapshot } = get(), { points: shown, celebrations } = preferencesOf(snapshot);
    const extra = shown && won.milestone ? `Y además: ${lowerFirst(rewardText(won.milestone, snapshot))}.` : won.full ? "Rutina completa." : "";
    const text = meta.toast ? [meta.toast, extra, shown && won.points > 0 && !isSensitive(snapshot, new Date()) && `+${won.points}`].filter(Boolean).join(" ") : "";
    if (text) get().notify(text, id);
    const big = shown && (won.level !== null || won.achievements.length > 0);
    if (celebrations && (big || won.project)) set(({ news }) => ({ news: { id: uid(), undo: text ? id : null, text, project: won.project || !!news?.project, level: shown ? Math.max(won.level ?? 0, news?.level ?? 0) || null : null, achievements: shown ? [...(news?.achievements ?? []), ...won.achievements] : [] } }));
    // They wait in the center, with no pop-up of their own.
    const { reminders, noticeLevel, noticeAwards } = preferencesOf(snapshot), now = new Date();
    if (shown && reminders && (noticeLevel === "all" || (noticeLevel === "choose" && noticeAwards))) {
      const awards = [...(won.level ? [awardNotice(levelId(won.level), `Nivel ${won.level}: ${LEVELS[won.level - 1]!.name}.`, now)] : []), ...won.achievements.map((id) => awardNotice(achievementId(id), `Logro: ${achievementOf(id)!.name}.`, now))];
      if (awards.length) commit({ notices: Object.fromEntries(awards.map((notice) => [notice.id, notice])) }, SILENT);
    }
    const what = won.level ? "level" : won.achievements.length ? "achievement" : won.project ? "project" : won.full ? "routine" : meta.moment;
    if (what && (shown || (what !== "level" && what !== "achievement"))) get().react(what); else if (meta.moment) get().react(meta.moment);
  }
  function persist(changes: Changes, entries?: ChangeEntry[]) {
    store.save(changes, entries).catch(() => get().notify("No se ha podido guardar en este navegador. Puede que no quede espacio."));
  }
  const event = (type: EventType, task: Task | null, minutes: number | null = null, stepId?: string) => eventFor(type, task, tools(), minutes, stepId);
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
    status: "loading", mode: "demo", snapshot: emptySnapshot(), log: [], toast: null, news: null, moment: null, thinking: false,
    skipped: new Set(), rejections: 0, situation: {}, sessionTone: null, rescueOffered: false, returning: false,

    async start() {
      if (store) return;
      store = createBrowserStore();
      try {
        const loaded = await store.load();
        const skipped = new Set<string>(JSON.parse(sessionStorage.getItem(SKIPPED) ?? "[]"));
        set({ ...loaded, skipped });
        if (!preferencesOf(loaded.snapshot).seeded) {
          commit({ ...exampleData(new Date()), preferences: { [PREFERENCES]: { ...DEFAULT_PREFERENCES, createdAt: new Date().toISOString(), seeded: true, pastCounted: true, noticesTold: true, setup: "open" } } }, SILENT);
        }
        countPast();
        checkReturn();
        set({ status: "ready" });
        store.onExternalChange((wiped) => (wiped ? location.reload() : void store.load().then((fresh) => set(fresh)).catch(() => {})));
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
      if (get().news?.undo === id) set({ news: null });
      persist(result.written, [result.entry]);
      get().notify("Hecho, como estaba antes.");
    },

    ...conversationSlice(core),
    ...preferencesSlice(core),
    ...noticesSlice(core),
    ...tasksSlice(core),
    ...projectsSlice(core),
    ...planningSlice(core),
    ...habitsSlice(core),
    ...companionSlice(core),
    ...analysisSlice(core),

    endReturn() { set({ returning: false }); savePreferences({ lastActiveDay: dayOf(new Date()) }); },

    deleteExamples() {
      const { snapshot } = get();
      const changes = Object.fromEntries(COLLECTIONS.map((name) => [name, Object.fromEntries(Object.values(snapshot[name]).filter((record) => record.example).map((record) => [record.id, null]))])) as Changes;
      commit(changes, { summary: "Borraste los datos de ejemplo", why: "Lo pediste tú.", toast: "Datos de ejemplo borrados." });
    },
    exportCopy() { savePreferences({ lastCopy: new Date().toISOString() }); return writeCopy(get().snapshot, new Date()); },
    async deleteEverything() {
      try { await store.wipe(); } catch { return get().notify("No se ha podido borrar. Tus datos siguen como estaban."); }
      localStorage.clear(); sessionStorage.clear();
      location.replace("/");
    },
    async importCopy(text) {
      const snapshot = readCopy(text);
      if (!snapshot) { get().notify("Ese archivo no es una copia de Nexto, o está dañado. No he cambiado nada."); return false; }
      try { await store.replace(snapshot); } catch { get().notify("No se ha podido guardar la copia. Tus datos siguen como estaban."); return false; }
      sessionStorage.removeItem(SKIPPED);
      set({ snapshot, log: [], news: null, skipped: new Set(), rejections: 0, situation: {} });
      if (!countPast("Copia recuperada. ")) get().notify("Copia recuperada.");
      return true;
    },
  };

  /** What was finished before there were points for it counts once, and is said once. */
  function countPast(said = ""): boolean {
    const { snapshot } = get();
    if (preferencesOf(snapshot).pastCounted) return false;
    const before = pointsOf(snapshot.rewards);
    const past = rewardPast(snapshot, new Date());
    const result = applyChanges(snapshot, { ...past, preferences: { [PREFERENCES]: { ...preferencesOf(snapshot), pastCounted: true } } }, { id: uid(), at: "", actor: "user", summary: "", why: "" });
    set({ snapshot: result.snapshot });
    persist(result.written);
    const more = pointsOf(result.snapshot.rewards) > before;
    if (more) get().notify(`${said}Lo que ya habías hecho también cuenta: está en Ajolote.`);
    return more;
  }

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

/** Dates, times and looks follow the preferences wherever they change: here, in another tab or from a copy. */
useApp.subscribe((state, before) => {
  if (state.snapshot.preferences === before.snapshot.preferences) return;
  const preferences = preferencesOf(state.snapshot);
  setZones(preferences.zones); setFormats(preferences);
  if (state.status === "ready" || state.snapshot.preferences[PREFERENCES]) keepLook(preferences);
});
