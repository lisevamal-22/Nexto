import { plain } from "./text";
import type { Snapshot } from "./types";

const SELF_HARM = /suicid|quitarme la vida|quitarme de en medio|(quiero|voy a|pienso en|ganas de) (morir|matar)me|(quiero|ganas de) morir\b|no quiero (seguir )?vivi(r|endo)|no quiero seguir aqui|hacerme dano|autolesi|acabar con mi vida|mejor muert[oa]\b/;
const EMERGENCY = /es una emergencia|no puedo respirar|me esta dando un infarto|dolor muy fuerte en el pecho|me (ha|han) pegado|me he tomado (muchas|todas las) pastillas/;

/** Checked before anything else, with or without AI. Errs on the side of showing help. */
export function needsUrgentHelp(text: string): boolean {
  const value = plain(text);
  return SELF_HARM.test(value) || EMERGENCY.test(value);
}
const HOURS = 6;
/** After a message like that, and until the conversation goes on or some hours pass, nothing celebrates. */
export function isSensitive(snapshot: Pick<Snapshot, "messages">, now: Date): boolean {
  let last: Snapshot["messages"][string] | null = null;
  for (const message of Object.values(snapshot.messages)) if (!last || message.createdAt > last.createdAt) last = message;
  return last?.source === "safety" && now.getTime() - Date.parse(last.createdAt) < HOURS * 3_600_000;
}
export const URGENT_REPLY =
  "Lo que cuentas es importante, y ahora mismo es lo único que importa. No tienes que pasar por esto a solas: hay personas preparadas para escucharte, a cualquier hora y gratis.";
