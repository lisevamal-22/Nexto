import { addDays, dayOf, isDay, isZone } from "@/domain/dates";
import { FOR_NOW, FOR_NOW_TEXT, MOST_DAYS, untilText } from "@/domain/for-now";
import { memoryText } from "@/domain/patterns";
import { zoneOf } from "@/domain/preferences";
import { lowerFirst } from "@/domain/text";
import type { Memory, Preferences } from "@/domain/types";
import { preferencesOf } from "./selectors";
import type { AppState, Core } from "./types";

export const SKIPPED = "skipped-suggestions";
type PreferencesPart = Pick<AppState, "setEnergy" | "setTone" | "configure" | "settle" | "setZone" | "zoneChanged" | "closeZoneReview" | "useMemory" | "setForNow" | "forgetAll" | "acceptPattern" | "editMemory" | "forget" | "skip" | "clearSkipped" | "answerObstacle">;

export function preferencesSlice({ set, get, uid, base, commit, event, savePreferences, whenSaved }: Core): PreferencesPart {
  return {
    setEnergy(energy) {
      const today = dayOf(new Date()), last = Object.values(get().snapshot.events).filter((item) => item.type === "energy" && dayOf(new Date(item.createdAt)) === today).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
      // Saying again the one that was already there still says how today is.
      if (last?.energy === energy && preferencesOf(get().snapshot).energy === energy) return;
      savePreferences({ energy }, Object.fromEntries(Object.entries(event("energy", null) ?? {}).map(([id, record]) => [id, { ...record!, energy }])));
      set({ rejections: 0 });
    },
    setTone(next) { savePreferences({ tone: next }); set({ sessionTone: null }); },
    configure(patch, said = "Guardado.") {
      const now = preferencesOf(get().snapshot);
      const changed = (Object.keys(patch) as (keyof Preferences)[]).filter((key) => JSON.stringify(now[key]) !== JSON.stringify(patch[key]));
      if (!changed.length) return;
      savePreferences(patch);
      if ("tone" in patch) set({ sessionTone: null });
      whenSaved(() => set({ toast: { id: uid(), text: said, undo: null, revert: Object.fromEntries(changed.map((key) => [key, now[key]])) } }));
    },
    settle: (patch) => savePreferences(patch),
    setZone(zone) {
      const { zones } = preferencesOf(get().snapshot);
      if (!isZone(zone) || zoneOf(preferencesOf(get().snapshot)) === zone) return;
      get().configure({ zones: [...zones, { zone, since: new Date().toISOString() }], zoneRefused: null }, "Guardado. Lo anterior se queda en su día.");
      set({ zoneChanged: true });
    },
    zoneChanged: false,
    closeZoneReview: () => set({ zoneChanged: false }),
    useMemory(key, on) {
      const memory = get().snapshot.memories[key];
      if (memory) commit({ memories: { [key]: { ...memory, off: !on } } }, { summary: `${on ? "Vuelvo a usar" : "Dejo de usar"}: ${memoryText(key, memory.value).text}`, why: "Lo cambiaste tú.", toast: on ? "Lo vuelvo a tener en cuenta." : "Guardado, pero ya no lo uso." });
    },
    setForNow(value, until) {
      if (!value) { if (get().snapshot.memories[FOR_NOW]) commit({ memories: { [FOR_NOW]: null } }, { summary: "Quitaste lo de estos días", why: "Lo pediste tú.", toast: "Quitado. Todo como siempre." }); return; }
      const today = dayOf(new Date());
      if (!until || !isDay(until) || until < today || until > addDays(today, MOST_DAYS)) return get().notify(`Hace falta un día entre hoy y dentro de ${MOST_DAYS}.`);
      commit({ memories: { [FOR_NOW]: { ...base(), id: FOR_NOW, status: "accepted", source: "said", value, until } } }, { summary: `Estos días: ${lowerFirst(FOR_NOW_TEXT[value].name)}`, why: "Lo elegiste tú. Se quita solo.", toast: `${untilText(until, today).replace(", incluido", "")}. Después se quita solo.` });
    },
    forgetAll() {
      const { snapshot } = get(), gone = Object.keys(snapshot.memories);
      commit({ memories: Object.fromEntries(gone.map((id) => [id, null])), insights: Object.fromEntries(Object.keys(snapshot.insights).map((id) => [id, null])) }, { summary: "Borraste lo que recordaba de ti", why: "Lo pediste tú.", toast: "Olvidado." });
    },
    acceptPattern(pattern) {
      const memory: Memory = { ...base(), id: pattern.key, status: "accepted", source: "pattern", value: pattern.value };
      commit({ memories: { [pattern.key]: memory } }, { summary: `Me dijiste que recuerde: ${memoryText(pattern.key, pattern.value).text}`, why: "Lo aceptaste en Configuración.", toast: "Lo tendré en cuenta." });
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
  };
}
