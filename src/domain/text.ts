/** Lower case without accents, keeping one character per character so indexes still match. */
export function plain(text: string): string {
  // Only what is not plain a–z needs taking apart. It runs many times over long texts.
  return text.normalize("NFC").replace(/[A-Z]+/g, (run) => run.toLowerCase()).replace(/\P{ASCII}/gu, (char) => {
    const base = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return base.length === char.length ? base : char;
  });
}
export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("es-ES") + text.slice(1);
}
export const lowerFirst = (text: string) => (/^\p{Lu}\p{Lu}/u.test(text) ? text : text.charAt(0).toLocaleLowerCase("es-ES") + text.slice(1));
const FILLER = new Set("a al de del el la los las un una unos unas para por con y en mi mis tu lo que hacer".split(" "));
function keywords(title: string): Set<string> {
  return new Set(plain(title).split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !FILLER.has(word)));
}
/** Same meaningful words, in any order. Deliberately strict: a false alarm costs attention. */
export function looksDuplicate(a: string, b: string): boolean {
  const left = keywords(a), right = keywords(b);
  if (!left.size || !right.size) return false;
  const shared = [...left].filter((word) => right.has(word)).length;
  return shared / Math.max(left.size, right.size) >= 0.75;
}

const SKIP = new Set(("a al de del el la los las lo un una uno unos unas para por con sin y e o en mi mis tu su me te se que he hemos ha han ya no si aun todavia sigo sigue esta este esto eso ese esa estoy es son era muy mas menos " +
  "consigo puedo logro capaz cuesta quiero tengo hay ponerme ponerte tema cosa cosas parte mitad poco rato algo casi medio hoy manana ayer semana viene mejor pasa pasar pasalo mover mueve cambia cambiar deja dejar dejamos dejalo pospon posponer aplaza aplazar " +
  "quita borra elimina cancela descarta olvida olvidate falta necesito divide dividir pasos paso desglosa como cuando donde ahora luego antes despues finalmente fin").split(" "));
/** Verbs that say nothing about which task it is. */
const VAGUE_VERB = /^(termin|acab|hac|hech|prepar|empez|empec|empie|segui|avanz|adelant|pon|pues|complet)/;
const VERB = /^[a-z]{2,}(ar|er|ir|arme|erme|irme|arlo|arla|ado|ido)$|^(hecho|escrito|visto|puesto|abierto|resuelto)$/;
const NOUN = new Set("taller alquiler mujer lugar hogar bar pedido mercado juzgado marido vestido celular".split(" "));

function parts(text: string): { nouns: Set<string>; verbs: Set<string>; vague: boolean } {
  const nouns = new Set<string>(), verbs = new Set<string>();
  let vague = false;
  for (const word of plain(text).split(/[^a-z0-9]+/)) {
    if (word.length < 2 || SKIP.has(word)) continue;
    if (VERB.test(word) && !NOUN.has(word)) { if (VAGUE_VERB.test(word)) vague = true; else verbs.add(word.slice(0, 4)); }
    else nouns.add(word.slice(0, 5));
  }
  return { nouns, verbs, vague };
}
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((word) => b.has(word)).length;

/** The tasks a phrase may be talking about. More than one means it is ambiguous. */
export function mentioned<T extends { title: string }>(phrase: string, tasks: T[]): T[] {
  const said = parts(phrase);
  const scored = tasks.map((task) => {
    const known = parts(task.title);
    const nouns = shared(said.nouns, known.nouns), verbs = shared(said.verbs, known.verbs);
    return { task, score: nouns ? nouns * 2 + verbs : said.nouns.size === 0 ? verbs : 0 };
  });
  const best = Math.max(0, ...scored.map((item) => item.score));
  return best ? scored.filter((item) => item.score === best).map((item) => item.task) : [];
}

/** Whether a new title names a task that already exists. */
export function sameTask(fresh: string, existing: string): "yes" | "maybe" | "no" {
  const a = parts(fresh), b = parts(existing);
  const common = shared(a.nouns, b.nouns);
  if (!common) return looksDuplicate(fresh, existing) ? "yes" : "no";
  const verbsFit = shared(a.verbs, b.verbs) > 0 || a.verbs.size === 0 || b.verbs.size === 0;
  if (!verbsFit) return "no";
  return common === a.nouns.size && b.nouns.size - common <= 2 ? "yes" : "maybe";
}

/** Verbs that say nothing by themselves: "hacer yoga" is about yoga. */
const LIGHT = new Set("hac sal ten pon da tom ir empez termin acab segu ido toc".split(" "));
const ROOT_SKIP = new Set("habito habitos rutina rutinas pagina paginas minuto minutos min hora horas vez veces vaso vasos dia dias semana mes cada todo todos toda todas antes dormir anteayer lunes martes miercoles jueves viernes sabado domingo solo hasta quiero voy".split(" "));
/** The part of a word that survives conjugation: "leído", "leí" and "leer" meet in "le". */
function root(word: string): string {
  if (/^(hecho|hice|hizo)$/.test(word)) return "hac";
  if (word === "escrito") return "escrib";
  if (/^(anduve|andado)$/.test(word)) return "and";
  return word.replace(/(?:(?:ar|er|ir)(?:me|te|se|lo|la|los|las)?|ados?|adas?|idos?|idas?|ando|iendo|yendo|es|as|os|[aeiou]|s)$/, "");
}
export function roots(text: string): Set<string> {
  const words = plain(text).split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !/^\d/.test(word) && !SKIP.has(word) && !ROOT_SKIP.has(word));
  return new Set(words.map(root).filter((part) => part && !LIGHT.has(part)));
}
/** How much of a title a sentence talks about: shared words that carry meaning. */
export function sharedRoots(phrase: string, title: string): number {
  const said = roots(phrase);
  return [...roots(title)].filter((part) => said.has(part)).length;
}
