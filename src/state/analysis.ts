import type { Insight } from "@/domain/analytics/insights";
import { dayOf } from "@/domain/dates";
import type { SavedInsight } from "@/domain/types";
import type { AppState, Core } from "./types";

type Analysis = Pick<AppState, "keepInsight" | "dismissInsight" | "dropInsight" | "setAnalysis">;

export function analysisSlice({ get, base, commit, savePreferences }: Core): Analysis {
  const record = (item: Insight, state: SavedInsight["state"]): SavedInsight => ({ ...base(), id: `${state}:${item.key}${state === "saved" ? `@${dayOf(new Date())}` : ""}`, key: item.key, state, title: item.title, text: item.text, facts: item.facts, from: item.span.from, to: item.span.to, value: item.value });
  return {
    keepInsight(item) {
      const saved = record(item, "saved");
      commit({ insights: { [saved.id]: saved } }, { summary: `Guardaste una observación: ${item.title}`, why: "Se queda como está hoy.", toast: "Guardada, tal como está hoy." });
    },
    dismissInsight(item) {
      const gone = record(item, "dismissed");
      // Also what "Lo que recuerdo de ti" says about the same thing.
      commit({ insights: { [gone.id]: gone }, ...(item.key === "daypart" ? { memories: { daypart: { ...base(), id: "daypart", status: "dismissed", source: "pattern", value: null } } } : {}) }, { summary: "Descartaste una observación", why: "Solo volverá si cambia claramente.", toast: "No te la enseño más." });
    },
    dropInsight(id) {
      const item = get().snapshot.insights[id];
      const memory = get().snapshot.memories[item?.key ?? id];
      // Forgotten from "Lo que recuerdo de ti", where there is no observation behind it.
      if (!item) { if (memory?.status === "dismissed") commit({ memories: { [id]: null } }, { summary: "Recuperaste una observación", why: "Lo pediste tú.", toast: "Volverá a salir si sigue siendo cierta." }); return; }
      commit({ insights: { [id]: null }, ...(item.state === "dismissed" && memory?.status === "dismissed" ? { memories: { [item.key]: null } } : {}) }, item.state === "saved" ? { summary: "Quitaste una observación guardada", why: "Lo pediste tú.", toast: "Quitada." } : { summary: "Recuperaste una observación", why: "Lo pediste tú.", toast: "Volverá a salir si sigue siendo cierta." });
    },
    setAnalysis: (patch) => savePreferences(patch),
  };
}
