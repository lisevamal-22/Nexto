import { plain } from "./text";

/**
 * People speak around things: "ay, pues… debería llamar al banco". What is kept is the thing itself: "llamar al banco".
 * Only what goes in front is taken off, and only when something is left behind.
 */
const VERB = "(?:tengo que|tenemos que|tendria que|tendriamos que|tenia que|teniamos que|hay que|habria que|habra que|debo|debemos|deberia|deberiamos|debia|necesito|necesitamos|necesitaria|necesitariamos|me falta|me faltaria|me hace falta|me toca|me tocaria|voy a tener que|vamos a tener que)";
const PENDING = "(?:tengo (?:que )?pendiente|me queda(?: pendiente)?|no (?:me )?(?:puedo|debo|quiero|tengo que) olvidar(?:me)?(?: de)?|no (?:se me puede|me puedo) olvidar|que no se me olvide|acordarme de|recordar(?! (?:al?|les?)\\b)|pendiente:?)";
const WISH = "(?:me gustaria|quiero|queria|querria|quisiera|me apetece|me apeteceria|estaria bien|tengo ganas de|algun dia|en algun momento|a ver si|ojala)";
/** Words that only make time while thinking. They mean nothing in front of anything. */
const PAUSE = "(?:a+y+|u+y+|a+h+|e+h+|e+m+|m{2,}|uf+|pues|bueno|vale|o sea|es que|total que|entonces|la verdad(?: es)? que|a ver(?! (?:si|al?)\\b))";
/** These do mean something elsewhere ("nada de energía", "mira el correo"), so they only go in front of a duty. */
const TURN = "(?:y|e|(?:y|ay|pues) si|nada mas|nada|eso|mira|oye|no se(?! si)|tambien|ademas|luego|despues|encima|aparte|por cierto|bien|yo|(?:yo )?(?:creo|pienso|supongo) que|igual(?= (?:tambien|deb|tend|hab|necesitaria))|(?:lo|la) (?:que|primero|primera|segundo|siguiente|otro|unico|ultimo|mas importante)(?: que)?|otra cosa(?: que)?)";
const GAP = "[\\s,.…:]+";
const OWED = new RegExp(`\\b(?:${VERB}|${PENDING})(?=\\s|$)`);
const TURNS = new RegExp(`^(?:(?:${PAUSE}|${TURN})${GAP}(?:que\\s+)?)+(?=(?:(?:hoy|manana|esta (?:tarde|noche|semana)|ahora)\\s+)?(?:${VERB}|${PENDING}|${WISH})\\s)`);
const PAUSES = new RegExp(`^(?:${PAUSE}${GAP})+(?=\\S)`);
const FRAME = new RegExp(`^(?:(?:${PAUSE}|${TURN}|${VERB}|${PENDING}|${WISH}|hoy(?: tambien)?|voy a|vamos a|hacer es|urgentemente|cuanto antes|sin falta|de una vez|ponerme (?:ya )?a(?= [a-z]+(?:ar|er|ir)))${GAP})+`);
const DAY = "(?:hoy|pasado manana|manana|esta (?:tarde|noche|semana)|(?:el )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))";
const DUTY_INSIDE = new RegExp(`,?\\s+(?=(?:(?:${PAUSE}|(?:y|ay) si|y|tambien|ademas|luego|despues|(?:yo )?creo que|y ${DAY})[\\s,]+)*(?:${VERB})\\s)`, "g");
const ENDS_IN_DAY = new RegExp(`,?\\s+${DAY}$`), STARTS_WITH_DAY = new RegExp(`^${DAY}\\s`);
const VERB_WORD = /\b[a-z]{2,}(?:ar|er|ir)(?:me|te|se|lo|la|le|los|las|les|nos|melo|mela|selo|sela)?\b/;

/** Something the person says they have to do, said firmly or not: "tengo que", "debería", "habría que". */
export const isOwed = (text: string) => OWED.test(plain(text)) && !isUndecided(text);
/** "Ya no tengo que…", "no sé si debería…", "¿qué debería…?": nothing to write down as a duty. */
export const isUndecided = (text: string) => new RegExp(`(?:^|\\s)(?:no|si|que|como|cuando)\\s+${VERB}\\s(?!olvid)`).test(plain(text).split(/[,;]/)[0]!.replace(/^(?:lo|la) (?:\S+ )?que /, ""));

export function withoutPauses(said: string): string {
  // "Sí, tengo que…" agrees. "Si tengo que…" is a condition, and stays.
  const text = said.normalize("NFC").replace(/^sí[\s,]+(?=(?:tengo|debo|neces|hay que|deber[ií]a|también))/iu, "");
  const flat = plain(text), match = flat.match(TURNS) ?? flat.match(PAUSES);
  return match ? text.slice(match[0].length) : text;
}
/** The thing itself, without "tengo que" or "debería" in front. */
export function thingItself(text: string): string {
  const source = text.normalize("NFC").trim(), match = plain(source).match(FRAME);
  const rest = match ? source.slice(match[0].length).trim() : source;
  if (!/[\p{L}\d]{2}/u.test(rest) || /^haber\b/.test(plain(rest))) return source;
  // "Necesito que me arreglen la caldera" is something to get done.
  return match && /^que\s/i.test(rest) && /\b(?:necesit\w+|falta)\s+$/.test(match[0]) ? `conseguir ${rest}` : rest;
}
/** Without a pause, dictation runs one duty into the next: "hacer la compra necesito llamar al banco". */
export function splitDuties(text: string): string[] {
  const source = text.normalize("NFC"), flat = plain(source), parts: string[] = [];
  const dayFirst = STARTS_WITH_DAY.test(plain(withoutPauses(source)));
  let from = 0;
  for (const { index } of flat.matchAll(DUTY_INSIDE)) {
    const before = flat.slice(from, index);
    // Only after a duty that already says what to do, and never inside "la lista de lo que tengo que…".
    if (!(OWED.test(before) || /\b(?:estoy|ando|me siento|me encuentro) \S+/.test(before)) || /(?:qué|cuál|cuánt\S+|cómo|dónde|quién)\s+\S+$/iu.test(source.slice(from, index)) || OWED.test(before) && !VERB_WORD.test(plain(thingItself(before))) || /\b(?:que|no|si|porque|cuando|como|donde|quien|cual|yo|solo|aun|todavia|ya)$/.test(before)) continue;
    // "El lunes tengo que… el martes tengo que…": whoever says the day first, says it first every time.
    const day = dayFirst ? before.match(ENDS_IN_DAY) : null, cut = day ? from + day.index! : index;
    parts.push(source.slice(from, cut)); from = cut;
  }
  parts.push(source.slice(from));
  return parts.map((part) => part.replace(/^[\s,]+|[\s,]+$/g, "")).filter(Boolean);
}
