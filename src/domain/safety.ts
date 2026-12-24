import { plain } from "./text";

const SELF_HARM = /suicid|quitarme la vida|quitarme de en medio|(quiero|voy a|pienso en|ganas de) (morir|matar)me|(quiero|ganas de) morir\b|no quiero (seguir )?vivi(r|endo)|no quiero seguir aqui|hacerme dano|autolesi|acabar con mi vida|mejor muert[oa]\b/;
const EMERGENCY = /es una emergencia|no puedo respirar|me esta dando un infarto|dolor muy fuerte en el pecho|me (ha|han) pegado|me he tomado (muchas|todas las) pastillas/;

/** Checked before anything else, with or without AI. Errs on the side of showing help. */
export function needsUrgentHelp(text: string): boolean {
  const value = plain(text);
  return SELF_HARM.test(value) || EMERGENCY.test(value);
}
export const URGENT_REPLY =
  "Lo que cuentas es importante, y ahora mismo es lo único que importa. No tienes que pasar por esto a solas: hay personas preparadas para escucharte, a cualquier hora y gratis.";
