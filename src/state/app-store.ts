"use client";
import { create } from "zustand";
import { closeDoor, readDoor, sendCode } from "@/ai/client";
import { askAccount } from "@/data/account";
import { readCopy, writeCopy } from "@/data/backup";
import { remote } from "@/data/sync";
import { count } from "@/data/usage";
import { exampleData } from "@/data/example-data";
import { createBrowserStore, failureOf, type DataStore } from "@/data/store";
import { base as newRecord, buildTask, eventFor, type Tools } from "@/domain/actions";
import { applyChanges, mergeChanges, overlay, stamped, undoChange, type ChangeEntry, type Changes } from "@/domain/changes";
import { isReturning } from "@/domain/converse";
import { achievementOf } from "@/domain/achievements";
import { dayOf, setFormats, setZones } from "@/domain/dates";
import { checkIntegrity, repairs } from "@/domain/integrity";
import { keepLook } from "@/domain/look";
import { awardNotice } from "@/domain/notices";
import { achievementId, LEVELS, levelId } from "@/domain/recognition";
import { withRelations } from "@/domain/relations";
import { earned, pointsOf, rewardPast, rewardText, type Won } from "@/domain/rewards";
import { isSensitive } from "@/domain/safety";
import { lowerFirst } from "@/domain/text";
import { guessCategory } from "@/domain/steps";
import { COLLECTIONS, emptySnapshot, type EventType, type Preferences, type Snapshot, type Task } from "@/domain/types";
import { accountSlice } from "./account";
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
    const before = get().snapshot, complete = withRelations(before, stamped(changes, id));
    const result = applyChanges(before, complete, { id, at: new Date().toISOString(), actor: meta.actor ?? "user", summary: meta.summary, why: meta.why });
    const logged = meta.log !== false;
    set((state) => ({ snapshot: result.snapshot, log: logged ? [result.entry, ...state.log] : state.log }));
    const won = earned(before, complete);
    const saved = persist(result.written, logged ? [result.entry] : undefined, before);
    keepAwards(won);
    // Nothing is said to be done until it is saved.
    void saved.then((ok) => { if (ok) recognize(won, meta, logged ? id : null); });
    return id;
  }
  /** They wait in the center, with no pop-up of their own. Saved together with what earned them. */
  function keepAwards(won: Won) {
    if (!won.level && !won.achievements.length) return;
    const { points: shown, reminders, noticeLevel, noticeAwards } = preferencesOf(get().snapshot), now = new Date();
    if (!shown || !reminders || !(noticeLevel === "all" || (noticeLevel === "choose" && noticeAwards))) return;
    const awards = [...(won.level ? [awardNotice(levelId(won.level), `Nivel ${won.level}: ${LEVELS[won.level - 1]!.name}.`, now)] : []), ...won.achievements.map((id) => awardNotice(achievementId(id), `Logro: ${achievementOf(id)!.name}.`, now))];
    if (awards.length) commit({ notices: Object.fromEntries(awards.map((notice) => [notice.id, notice])) }, SILENT);
  }
  /** Says what a change has meant, all in one message: the figure in the toast, or a small panel for the big things. */
  function recognize(won: Won, meta: Meta, id: string | null) {
    const { snapshot } = get(), { points: shown, celebrations } = preferencesOf(snapshot);
    const extra = shown && won.milestone ? `Y además: ${lowerFirst(rewardText(won.milestone, snapshot))}.` : won.full ? "Rutina completa." : "";
    const text = meta.toast ? [meta.toast, extra, shown && won.points > 0 && !isSensitive(snapshot, new Date()) && `+${won.points}`].filter(Boolean).join(" ") : "";
    if (text) get().notify(text, id);
    const big = shown && (won.level !== null || won.achievements.length > 0);
    if (celebrations && (big || won.project)) set(({ news }) => ({ news: { id: uid(), undo: text ? id : null, text, project: won.project || !!news?.project, level: shown ? Math.max(won.level ?? 0, news?.level ?? 0) || null : null, achievements: shown ? [...(news?.achievements ?? []), ...won.achievements] : [] } }));
    const what = won.level ? "level" : won.achievements.length ? "achievement" : won.project ? "project" : won.full ? "routine" : meta.moment;
    if (what && (shown || (what !== "level" && what !== "achievement"))) get().react(what); else if (meta.moment) get().react(meta.moment);
  }

  // --- Saving. The screen changes at once, and what one gesture writes is saved together, all or nothing.
  interface Batch { changes: Changes; entries: ChangeEntry[]; base: Changes }
  let batch: Batch | null = null, saving: Promise<boolean> = Promise.resolve(true), failed: Batch | null = null, writes = 0, savedHere = () => {};
  /** `before`: the data these changes start from. The promise says whether they were saved. */
  function persist(changes: Changes, entries: ChangeEntry[] = [], before: Snapshot): Promise<boolean> {
    writes++;
    const base = Object.fromEntries(Object.entries(changes).map(([name, records]) => [name, Object.fromEntries(Object.keys(records ?? {}).map((id) => [id, before[name as keyof Snapshot][id] ?? null]))])) as Changes;
    if (batch) { batch = join(batch, { changes, entries, base }); return saving; }
    batch = { changes, entries, base };
    return (saving = Promise.resolve().then(flush));
  }
  /** The first `base` of each record is the one that is on disk. */
  const join = (first: Batch, next: Batch): Batch => ({ changes: mergeChanges(first.changes, next.changes), base: mergeChanges(next.base, first.base), entries: [...first.entries.filter((entry) => !next.entries.some((other) => other.id === entry.id)), ...next.entries] });
  async function flush(): Promise<boolean> {
    const current = batch!;
    batch = null;
    try {
      const { joined, gone } = await store.save(current.changes, current.entries, current.base);
      if (joined.length || gone.length) {
        await refresh();
        mend();
        const seen = (names: readonly string[]) => names.some((name) => ["tasks", "projects", "habits", "routines", "blocks", "notes"].includes(name));
        if (seen(gone)) get().notify("Esto se ha borrado en otra pestaña, así que tu cambio no se ha guardado.");
        else if (seen(joined)) get().notify("También lo habías cambiado en otra pestaña. He juntado los dos cambios.");
      }
      savedHere();
      return true;
    } catch {
      failed = failed ? join(failed, current) : current;
      // What is on the screen must be what is really saved.
      await refresh().catch(() => {});
      set({ unsaved: { text: wordsOf(failed) } });
      return false;
    }
  }
  const wordsOf = ({ changes, entries }: Batch): string => {
    const words = [...entries.map((entry) => entry.summary), ...Object.values(changes.messages ?? {}).flatMap((message) => (message?.role === "user" ? [`Tu mensaje: «${message.text}»`] : []))].filter(Boolean);
    return `No se ha podido guardar${words.length ? `: ${words.slice(0, 3).join(". ")}` : ""}. Puede que no quede espacio en este navegador.`;
  };
  /** Reads what is stored. If something was written meanwhile, it reads again, so a change just made never disappears. */
  async function refresh() {
    for (let turn = 0; turn < 20; turn++) {
      const seen = writes, { snapshot, log } = await store.load();
      if (seen === writes) return set({ snapshot, log });
    }
  }
  /** Removes links to what no longer exists, and leaves it written in the log. */
  function mend() {
    const { snapshot } = get(), problems = checkIntegrity(snapshot).filter((problem) => problem.rule !== "key");
    if (!problems.length) return;
    commit(repairs(snapshot, problems), { actor: "assistant", summary: problems.length === 1 ? "Arreglé un dato que no encajaba" : `Arreglé ${problems.length} datos que no encajaban`, why: "Apuntaban a algo que ya no existe. Lo que tú escribiste sigue igual." });
  }
  async function door() {
    const { mode, code, account } = await readDoor();
    set({ mode: mode === "ai" ? "ai" : "demo", aiCode: account ? "account" : mode === "locked" ? "missing" : code ? "given" : "none" });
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
  const core: Core = { set, get, uid, store: () => store, tools, base, commit, persist, reload: async () => { await refresh(); mend(); }, readDoor: door, onSaved: (then) => { savedHere = then; }, whenSaved: (then) => void saving.then((ok) => { if (ok) then(); }), event, withTask, newTask, savePreferences };

  const { startAccount, ...account } = accountSlice(core);

  return {
    ...account,
    status: "loading", failure: null, mode: "demo", aiCode: "none", snapshot: emptySnapshot(), log: [], toast: null, unsaved: null, news: null, moment: null, thinking: false,
    skipped: new Set(), rejections: 0, situation: {}, sessionTone: null, rescueOffered: false, returning: false,

    async start() {
      if (store) return;
      store = createBrowserStore();
      try {
        const { apart, ...loaded } = await store.load();
        const skipped = new Set<string>(JSON.parse(sessionStorage.getItem(SKIPPED) ?? "[]"));
        set({ ...loaded, skipped });
        if (!preferencesOf(loaded.snapshot).seeded) {
          commit({ ...exampleData(new Date()), preferences: { [PREFERENCES]: { ...DEFAULT_PREFERENCES, createdAt: new Date().toISOString(), seeded: true, pastCounted: true, noticesTold: true, setup: "open" } } }, SILENT);
        }
        mend();
        countPast();
        checkReturn();
        if (apart) get().notify(apart === 1 ? "Hay un dato que no puedo leer. Lo he dejado aparte, sin borrarlo: está en «Descargar mis datos tal como están»." : `Hay ${apart} datos que no puedo leer. Los he dejado aparte, sin borrarlos: están en «Descargar mis datos tal como están».`);
        set({ status: "ready" });
        store.onExternalChange((wiped) => (wiped ? location.reload() : void refresh().catch(() => {})));
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkReturn(); });
        addEventListener("beforeunload", (event) => { if (get().unsaved) event.preventDefault(); });
      } catch (error) {
        set({ status: "failed", failure: failureOf(error) });
        return;
      }
      await Promise.all([door(), startAccount().catch(() => {})]);
    },

    notify: (text, undo = null) => set({ toast: { id: uid(), text, undo } }),
    dismissToast: () => set({ toast: null }),

    async openAi(code) {
      const problem = await sendCode(code);
      if (!problem) set({ mode: "ai", aiCode: "given" });
      return problem;
    },
    async closeAi() { if (await closeDoor()) { set({ mode: "demo", aiCode: "missing" }); get().notify("La IA queda cerrada en este navegador."); } else get().notify("No he podido cerrarla ahora. Prueba dentro de un momento."); },

    retrySaving() {
      const again = failed;
      if (!again) return;
      failed = null;
      const before = get().snapshot;
      set((state) => ({ unsaved: null, snapshot: overlay(before, again.changes), log: [...again.entries.toReversed(), ...state.log.filter((entry) => !again.entries.some((other) => other.id === entry.id))] }));
      writes++;
      batch = batch ? join(again, batch) : again;
      void (saving = Promise.resolve().then(flush)).then((ok) => { if (ok) get().notify("Guardado."); });
    },
    settledSaving: () => saving,
    giveUpSaving() { failed = null; set({ unsaved: null }); },
    rawCopy: () => store.raw(),

    undo(id) {
      const entry = get().log.find((item) => item.id === id);
      const before = get().snapshot, result = entry && undoChange(before, entry);
      if (!result) return get().notify("Esto ha cambiado después. Deshaz primero lo más reciente.");
      set((state) => ({ snapshot: result.snapshot, log: state.log.map((item) => (item.id === id ? result.entry : item)) }));
      if (entry.actor === "assistant") count("undone");
      if (get().news?.undo === id) set({ news: null });
      void persist(result.written, [result.entry], before).then((ok) => { if (ok) get().notify("Hecho, como estaba antes."); });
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
      // The account goes first: if it cannot be emptied, nothing is touched and it can be tried again.
      if (get().account.status === "on") {
        try { await remote.empty(); } catch { return get().notify("Para borrarlo también de tu cuenta hace falta conexión y la sesión abierta. No he borrado nada."); }
        await askAccount({ do: "leave" });
      }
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
      savedHere();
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
    void persist(result.written, [], snapshot);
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
