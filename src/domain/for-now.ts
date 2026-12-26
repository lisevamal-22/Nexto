import { addDays, dayOf, relativeDay, weekday } from "./dates";
import { plain } from "./text";
import type { Memory, Snapshot } from "./types";

/** What is true for a few days and ends by itself. It is said by the user, never deduced, and it changes no preference. */
export const FOR_NOW = "now", MOST_DAYS = 30;
export type ForNow = "tired" | "busy";
export const FOR_NOW_TEXT: Record<ForNow, { name: string; use: string }> = {
  tired: { name: "Vas con menos energía", use: "Te propongo cosas más ligeras, aunque marques energía media." },
  busy: { name: "Tienes poco tiempo", use: "Te propongo antes lo que cabe en un rato corto." },
};
export const isOver = (memory: Memory, today: string) => !!memory.until && memory.until < today;
/** What can be used today: accepted, not put aside, and not finished. */
export const inUse = (memory: Memory | undefined, today: string): memory is Memory => memory?.status === "accepted" && !memory.off && !isOver(memory, today);
export function forNow(snapshot: Pick<Snapshot, "memories">, now: Date): ForNow | null {
  const memory = snapshot.memories[FOR_NOW];
  return inUse(memory, dayOf(now)) && (memory.value === "tired" || memory.value === "busy") ? memory.value : null;
}
export const untilText = (until: string, today: string) => `Hasta ${relativeDay(until, today)}, incluido`;
export const sundayOf = (today: string) => addDays(today, (7 - weekday(today)) % 7);

const DAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const TIRED = /\b(agotad|cansad|sin energia|con poca energia|baj[oa] de energia|sin fuerzas|flojit|floj[oa]\b|enferm|convalecient)/, BUSY = /\b(muy liad|a tope|hasta arriba|sin tiempo|con poco tiempo|poco tiempo|sin un minuto|de examenes|desbordad)/;
/** "Esta semana voy sin energía": only with its span said. Without it, it is about now, and for that there is the energy. */
export function forNowSaid(text: string, today: string): { value: ForNow; until: string } | null {
  for (const sentence of plain(text).split(/[.!?\n;]+/)) {
    const value: ForNow | null = TIRED.test(sentence) ? "tired" : BUSY.test(sentence) ? "busy" : null;
    if (!value || /\b(no (estoy|voy|ando)|(la )?semana pasada|estaba|estuve|mi (madre|padre|herman[oa]|hij[oa]|pareja|perr[oa]|gat[oa]))\b/.test(sentence)) continue;
    const named = /\bhasta (?:el |este )?(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/.exec(sentence);
    if (named) return { value, until: addDays(today, (DAYS.indexOf(named[1]!) - weekday(today) + 7) % 7 || 7) };
    if (/\b(esta semana|lo que queda de semana)\b/.test(sentence)) return { value, until: sundayOf(today) };
    if (/\b(estos dias|unos dias|una temporada|ultimamente)\b/.test(sentence)) return { value, until: addDays(today, 6) };
  }
  return null;
}
