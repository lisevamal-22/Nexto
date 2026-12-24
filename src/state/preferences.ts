import { dayOf, isTime } from "@/domain/dates";
import { memoryText } from "@/domain/patterns";
import type { Memory } from "@/domain/types";
import { preferencesOf } from "./selectors";
import type { AppState, Core } from "./types";

export const SKIPPED = "skipped-suggestions";
type PreferencesPart = Pick<AppState, "setEnergy" | "setTone" | "setDetectPatterns" | "acceptPattern" | "editMemory" | "forget" | "setHours" | "setNotices" | "skip" | "clearSkipped" | "answerObstacle">;

export function preferencesSlice({ set, get, base, commit, event, savePreferences }: Core): PreferencesPart {
  return {
    setEnergy(energy) {
      const today = dayOf(new Date()), last = Object.values(get().snapshot.events).filter((item) => item.type === "energy" && dayOf(new Date(item.createdAt)) === today).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
      // Saying again the one that was already there still says how today is.
      if (last?.energy === energy && preferencesOf(get().snapshot).energy === energy) return;
      savePreferences({ energy }, Object.fromEntries(Object.entries(event("energy", null) ?? {}).map(([id, record]) => [id, { ...record!, energy }])));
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
    setHours(patch) {
      const { dayStart, dayEnd } = { ...preferencesOf(get().snapshot), ...patch };
      if (!isTime(dayStart) || !isTime(dayEnd)) return;
      if (dayStart >= dayEnd) return get().notify("La hora de terminar tiene que ser después de la de empezar.");
      savePreferences({ dayStart, dayEnd });
    },

    setNotices: (patch) => savePreferences(patch),
    skip(taskId) {
      const skipped = new Set([...get().skipped, taskId]);
      sessionStorage.setItem(SKIPPED, JSON.stringify([...skipped]));
      set((state) => ({ skipped, rejections: state.rejections + 1 }));
    },
    clearSkipped() { sessionStorage.removeItem(SKIPPED); set({ skipped: new Set(), rejections: 0, situation: {} }); },
    answerObstacle: (obstacle) => set((state) => ({ rejections: 0, situation: { ...state.situation, obstacle } })),
  };
}
