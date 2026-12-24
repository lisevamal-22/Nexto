import { addDays, weekday } from "@/domain/dates";
import { nextMonday } from "@/domain/actions";
import { capitalize, lowerFirst, mentioned, plain } from "@/domain/text";
import type { TaskIntent } from "@/domain/types";
import type { OrganizedItem, Understood } from "./contract";
import { isInfinitive, organizeLocally, readWhen, splitIdeas } from "./local-parser";

/** Rule-based understanding for demo mode. Handles simple wording and admits when it does not understand. */

export interface KnownTask { ref: string; title: string }
interface Input { text: string; today: string; tasks: KnownTask[]; /** The task the conversation was about. */ focus: string | null }

const FEELING = /\b((estoy|ando|voy|me siento|me encuentro) (muy |super |tan |un poco |bastante |fatal|mal|totalmente )*(agobiad|desbordad|saturad|estresad|agotad|cansad|bloquead|abrumad|perdid|triste|nervios|frustrad|desanimad|fatal|mal)\w*|no (puedo mas|puedo con (todo|nada|tanto)|llego a todo|doy abasto|se por donde empezar)|todo me (supera|puede)|me supera todo|(que|menudo) agobio|es demasiado)\b/;
const READY = /^(vamos|venga|dale|al lio|empecemos|estoy list[oa]|a por ello)\b|\b(con|tengo) (muchas )?ganas\b/;
const PRESSING = /^(?:es|me corre) (?:muy )?(?:urgente|importante|prisa) (?=[a-z]+(?:ar|er|ir)\b)/;
const NOT_YET = /\b((todavia|aun) no|sigo sin|no (lo |la )?(he|hemos) \w+)/;
const STUCK = /\b(no (consigo|logro|soy capaz|me sale|puedo con|se como (empezar|seguir))|me cuesta|(me he|estoy) (atascad|bloquead|trabad)\w*|se me (atraganta|resiste))\b/;
const PARTIAL = /\b(la mitad|(una|solo una|solo) parte|parte de|un poco|un rato|algo de|casi (he|esta|todo)|a medias|he (empezado|avanzado|adelantado))\b/;
const DONE = /\b(?:he|hemos) ([a-z]+(?:ado|ido|cho|sto|rto|ito|elto))\b/;
const DONE_SHORT = /^(ya (esta|lo tengo|termine|acabe)|hecho|list[oa]|terminad[oa]|acabad[oa])\b/;
const NOT_DONE_VERBS = /^(pensado|estado|sido|tenido|dormido|quedado|sentido|querido|podido|decidido|visto|olvidado|parado|dicho|perdido|recibido|discutido|enfadado)$/;
const MOVE = /\b(mejor|pasa(r|lo|la)?|muev[eo]\w*|mover\w*|cambi[ae]\w*|cambiar\w*|aplaz\w+|pospon\w*|retras\w+|dej(a|o|ar|amos|emos)(lo|la)?)\b/;
const DROP = /\b(ya no (hace falta|necesito|quiero|tengo que|voy a)|olvidate de|olvida|quita|borra|elimina|cancela|descarta)\b/;
const SPLIT = /\b(divid[eo]\w*|dividir|divideme|desglosa\w*|descompon\w*|trocea\w*|en pasos|paso a paso)\b/;
const NEXT = /\b(por donde (empiezo|empezar|sigo)|que (hago|toca|me recomiendas|me propones|deberia hacer)|siguiente paso|que hago (ahora|primero)|ayudame a (priorizar|elegir|decidir)|que es lo mas importante)\b/;
const TODAY = /\bque (tengo|hay|toca) (para )?hoy\b/;
const MEMORY = /\bque (recuerdas|sabes|has aprendido) de mi\b/;
const DIRECT = /\b(mas (direct|breve|clar|concis)\w*|ve al grano|al grano|menos rollo|sin rodeos)\b/;
const WARM = /\bmas (cercan|carinos|amable|suave|calid)\w*\b/;
const REMIND = /^(?:por favor )?(?:que no se me olvide|recuerdame|recordarme|avisame(?: de)?|no olvidar)\s+(?:que |de )?/;
const NOTE_DOWN = /^(?:(?:puedes|podrias) )?(?:apunta(?:r|me)?|anota(?:r|me)?|anade|anadir|agrega(?:r)?)\s+(?:que )?/;
const MAYBE = /^(igual|quiza|quizas|a lo mejor|tal vez|puede que|y si)\b/;
const BEFORE = /^(antes de|para) ([a-z]+(?:ar|er|ir)\w* .+?),? (?:primero |antes )?(?:tengo que|necesito|hay que|debo) (.+)$/;

export function understandLocally({ text, today, tasks, focus }: Input): Understood {
  const result: Understood = { urgent_help: false, emotion: "none", reply: "", new_items: [], task_actions: [], wants_next: false, hypothetical: null, tone_request: null, energy_request: null, best_time: null, local: { reminder: false, question: null } };
  const act = (intent: TaskIntent, phrase: string, date: string | null = null) => {
    const found = mentioned(phrase, tasks).map((task) => task.ref);
    // "Ya está" or "me he atascado", with nothing else, talks about the current task.
    const refs = found.length ? found : focus && !hasSubject(phrase) ? [focus] : [];
    result.task_actions.push({ intent, refs, said: subject(phrase), date });
    return true;
  };
  const known = (phrase: string) => mentioned(phrase, tasks).length > 0 || (!!focus && !hasSubject(phrase));
  const addItems = (idea: string) => { for (const item of organizeLocally(idea, today, "adaptive").items) result.new_items.push(item); };

  for (const [, raw, mark] of text.normalize("NFC").matchAll(/([^\n.!?…;]+(?:\.(?=\S)[^\n.!?…;]+)*)([.!?…;]*)/g)) {
    const sentence = raw!.trim().replace(/^[¿¡]+/, "");
    const flat = plain(sentence);
    if (!flat) continue;
    if (NEXT.test(flat) && !/no se por donde/.test(flat)) { result.wants_next = true; if (READY.test(flat) && result.emotion === "none") result.emotion = "ready"; continue; }
    if (TODAY.test(flat)) { result.local!.question = "today"; continue; }
    if (MEMORY.test(flat)) { result.local!.question = "memory"; continue; }
    if (DIRECT.test(flat) && flat.length < 60) { result.tone_request = "direct"; continue; }
    if (WARM.test(flat) && flat.length < 60) { result.tone_request = "supportive"; continue; }
    const time = flat.match(/\b(?:trabajo|rindo|me concentro|funciono|me cunde|prefiero trabajar) (?:mucho )?(?:mejor |mas )?(?:por|de) la (manana|tarde|noche)\b/);
    if (time) { result.best_time = ({ manana: "morning", tarde: "afternoon", noche: "evening" } as const)[time[1] as "manana"]; continue; }
    if (/\b(poca|sin|nada de) energia\b|\benergia baja\b/.test(flat)) { result.energy_request = "low"; continue; }
    if (/\bmucha energia\b|\benergia alta\b/.test(flat)) { result.energy_request = "high"; continue; }

    const order = flat.match(BEFORE);
    if (order) {
      const at = order[1]!.length + 1;
      const later = sentence.slice(at, at + order[2]!.length), first = sentence.slice(sentence.length - order[3]!.length);
      const start = result.new_items.length;
      addItems(`tengo que ${first}`); addItems(`tengo que ${later}`);
      if (result.new_items.length === start + 2) result.new_items[start + 1]!.depends_on = start;
      continue;
    }
    if (mark!.includes("?") && !NOTE_DOWN.test(flat) && /^(que|como|cuando|cual|quien|donde|por que|cuant\w+|puedes|podrias|me puedes|tienes|hay|crees|es|tengo)\b/.test(flat)) { result.local!.question = "unknown"; continue; }

    let shared: string | null = null;
    for (const idea of splitIdeas(sentence)) {
      const said = plain(idea);
      const { day } = when(idea, today);
      if (STUCK.test(said) && !/por donde empezar|puedo con (todo|nada|tanto)/.test(said)) { result.emotion = "stuck"; if (known(idea) || hasSubject(idea)) act("obstacle", idea); continue; }
      if (FEELING.test(said)) { result.emotion = "overwhelmed"; continue; }
      if (READY.test(said) && said.length < 25) { result.emotion = "ready"; result.wants_next = true; continue; }
      if (NOT_YET.test(said) && !PARTIAL.test(said) && act("still_open", idea)) continue;
      if (PARTIAL.test(said) && /\b(he|hemos|llevo|tengo|esta)\b/.test(said) && act("progress", idea)) continue;
      const done = said.match(DONE);
      if ((done && !NOT_DONE_VERBS.test(done[1]!)) || DONE_SHORT.test(said)) { act("complete", idea); continue; }
      if (DROP.test(said) && known(idea)) { act("archive", idea); continue; }
      if (MOVE.test(said) && !isInfinitive(said.match(/^[a-z]+/)?.[0]) && known(idea)) { act("change_date", when(idea, today).rest, day); continue; }
      if (SPLIT.test(said) && known(idea)) { act("decompose", idea); continue; }
      if (MAYBE.test(said)) { result.hypothetical = capitalize(idea); continue; }

      const reminder = said.match(REMIND), note = said.match(NOTE_DOWN), pressing = said.match(PRESSING);
      const body = reminder ? idea.slice(reminder[0].length) : note ? idea.slice(note[0].length) : pressing ? idea.slice(pressing[0].length) : idea;
      const before = result.new_items.length;
      addItems(reminder || note || pressing ? `tengo que ${body}` : body);
      const added = result.new_items.slice(before);
      if (pressing) for (const item of added) item.priority = 3;
      if (reminder) {
        result.local!.reminder = true;
        for (const item of added) if (!isInfinitive(plain(item.title).split(" ")[0])) item.title = `Acordarme de ${lowerFirst(item.title)}`.replace(/ de el /, " del ");
      }
      // "Mañana tengo que A, B y C": the date probably covers the whole list, but it was only said once.
      const [item] = added as (OrganizedItem | undefined)[];
      if (item?.type === "task") {
        if (item.deadline && before === result.new_items.length - 1 && /^(manana|hoy|pasado manana|el \w+|esta (tarde|noche|semana)) (tengo|hay|debo|necesito)/.test(said)) shared = item.deadline;
        else if (!item.deadline && shared && isInfinitive(plain(idea).split(" ")[0])) { item.deadline = shared; item.deadline_explicit = false; }
        else if (item.deadline) shared = null;
      }
    }
  }
  return result;
}

/** Same as `readWhen`, plus vague references that only make sense when moving something. */
function when(idea: string, today: string): { day: string | null; rest: string } {
  const flat = plain(idea);
  const vague = flat.match(/\b(?:para |a )?(?:la semana que viene|la proxima semana|(?:este|el) (?:finde|fin de semana))\b/);
  if (!vague) return readWhen(idea, today);
  return { day: /fin/.test(vague[0]) ? addDays(today, (6 - weekday(today) + 7) % 7 || 7) : nextMonday(today), rest: idea.slice(0, vague.index) + idea.slice(vague.index! + vague[0].length) };
}
const EMPTY = new Set("ya esta lo la los las he hemos hecho hecha listo lista terminado terminada acabado acabada solo una parte la mitad un poco rato algo casi me atascado atascada bloqueado bloqueada estoy no consigo puedo con esto eso se como seguir empezar todavia aun de el todo a medias avanzado empezado adelantado aqui mejor para pasalo pasala dejalo dejamos dejar divide divideme en pasos dividelo dividela por fin tengo termine acabe cuesta".split(" "));
/** Whether the phrase names something, beyond "ya está" or "solo una parte". */
function hasSubject(phrase: string): boolean {
  return plain(phrase).split(/[^a-z0-9]+/).some((word) => word && !EMPTY.has(word));
}
function subject(phrase: string): string {
  const cut = phrase.normalize("NFC");
  const match = plain(cut).match(/^(?:.*?\b(?:no )?(?:he|hemos) [a-z]+ |.*?\blo de |.*?\bcon |sigo sin |.*?\bno consigo )/);
  return capitalize((match ? cut.slice(match[0].length) : cut).trim());
}
