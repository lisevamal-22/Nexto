import type { Moment } from "./companion";

/**
 * What the axolotl says. Short, for any gender, and never about time away, points or what is left.
 * These lines are only for company: nothing the user needs to know is said here alone.
 */
export const VOICE = {
  greeting: ["¡Hola! ¡Qué alegría!", "¡Qué bien verte!", "¡Qué bien tenerte por aquí!", "Mira qué piedra he encontrado.", "Me quedo un rato contigo.", "Hoy estoy de buen humor."],
  step: ["¡Bien! Un paso es un paso.", "Eso ya está en marcha.", "Lo he visto. Me ha gustado.", "Así, poco a poco."],
  partial: ["Eso también cuenta.", "Un rato es un rato.", "Lo hecho, hecho está.", "Ese pequeño avance también cuenta.", "Hasta aquí está muy bien."],
  finished: ["¡Hecho! Me doy una vuelta para celebrarlo.", "¡Toma ya!", "Esto merece un baile.", "¡Qué gusto da terminar algo!"],
  company: ["Vamos despacio, que no hay prisa.", "Vamos a nuestro ritmo.", "¿Hacemos algo pequeñito?", "Estoy aquí al lado.", "Una cosa pequeña, y ya veremos.", "Hoy podemos ir con calma."],
  back: ["¡Qué bien que estés por aquí!", "Te guardaba el sitio.", "¡Hola! Tengo ganas de enseñarte cosas.", "Me alegra verte de nuevo."],
  night: ["Duerme hecho un ovillo.", "Respira despacito.", "Sueña con el lago.", "Mueve una branquia en sueños."],
  play: ["Da una vuelta por su cuarto.", "Empuja algo con el hocico.", "Está muy entretenido.", "Ensaya una voltereta."],
} as const;
export type Voice = keyof typeof VOICE;

const VOICE_OF: Partial<Record<Moment, Voice>> = { greeted: "greeting", touched: "greeting", step: "step", habit: "step", partial: "partial", skipped: "company", rescue: "company", returned: "back", task: "finished", routine: "finished", project: "finished", level: "finished", achievement: "finished", playing: "play" };
export const voiceOf = (moment: Moment): Voice | null => VOICE_OF[moment] ?? null;

/** Another line of the group, never the one said last. `pick` goes from 0 to 1. */
export function lineOf(voice: Voice, last: string | null, pick: number): string {
  const lines = VOICE[voice].filter((line) => line !== last);
  return lines[Math.min(lines.length - 1, Math.floor(pick * lines.length))]!;
}
