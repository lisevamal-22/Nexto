import type { ANALYSIS_QUESTIONS } from "@/domain/analytics/answers";
import { addDays, nextWeekday, weekday } from "@/domain/dates";
import { nextMonday } from "@/domain/actions";
import { isOwed, splitDuties, withoutPauses } from "@/domain/spoken";
import { capitalize, lowerFirst, mentioned, plain } from "@/domain/text";
import type { Repeat, TaskIntent } from "@/domain/types";
import { appItem } from "@/domain/converse-progress";
import type { OrganizedItem, Understood } from "./contract";
import { habitSentence, habitIdea, type HabitWorld } from "./local-habits";
import { isInfinitive, organizeLocally, readWhen, splitIdeas } from "./local-parser";

/** Rule-based understanding for demo mode. Handles simple wording and admits when it does not understand. */

export interface KnownTask { ref: string; title: string }
interface Input { text: string; today: string; tasks: KnownTask[]; projects?: { ref: string; name: string }[]; habits?: KnownTask[]; routines?: { ref: string; name: string }[]; /** The task the conversation was about. */ focus: string | null }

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
const WHAT_DAY = /^(?:y )?que (?:tengo|hay|toca|me espera|planes tengo)\b(?: para)? ?(.*)$/;
const PLAN = /^(?:pon(?:me|er|lo|la)?|mete(?:me|r|lo|la)?|planifica\w*|programa\w*|agenda\w*|apuntame|reservame|coloca\w*)\b/;
const OFF_CALENDAR = /\b(quita|saca|borra|elimina)\w* .*\b(del|de el) calendario\b/;
const START = /^(?:empiezo|me pongo|voy a empezar|estoy) (?:ya )?con\b/;
const ASSIGN = /^(?:mete|pon|pasa|mueve|anade|incluye|lleva)\w* (.+?) (?:en|a|al|dentro de) (?:el |la )?(?:proyecto )?(?:de |del )?(.+)$/;
const NEW_PROJECT = /^(?:crea(?:me)?|abre|monta|haz(?:me)?|nuevo|quiero crear) (?:un |el )?(?:nuevo )?proyecto\s*(?:nuevo )?(?:para |de |llamado |que se llame |:)?\s*(.+)$/;
const PROJECT_VERBS: [RegExp, "pause" | "resume" | "finish" | "archive"][] = [[/^(pausa|para|congela|aparca)\w*\b/, "pause"], [/^(reactiva|retoma|reanuda|activa)\w*\b/, "resume"], [/^(termina|cierra|acaba|finaliza|da por terminado)\w*\b/, "finish"], [/^(archiva)\w*\b/, "archive"]];
const VAGUE = /^(?:(?:tengo|esta|falta|queda) )?(?:lo de|lo del|el tema de|el tema del|eso de|eso del)\b/;
const MEMORY = /\bque (recuerdas|sabes|has aprendido) de mi\b/;
const DIRECT = /\b(mas (direct|breve|clar|concis)\w*|ve al grano|al grano|menos rollo|sin rodeos)\b/;
const WARM = /\bmas (cercan|carinos|amable|suave|calid)\w*\b/;
const REMIND = /^(?:por favor )?(?:que no se me olvide|recuerdame|recordarme|avisame(?: de)?|no olvidar)\s+(?:que |de )?/;
const NOTE_DOWN = /^(?:(?:puedes|podrias) )?(?:apunta(?:r|me)?|anota(?:r|me)?|anade|anadir|agrega(?:r)?)\s+(?:que )?/;
const MAYBE = /^(igual|quiza|quizas|a lo mejor|tal vez|puede que|y si)\b/;
const BEFORE = /^(antes de|para) ([a-z]+(?:ar|er|ir)\w* .+?),? (?:primero |antes )?(?:tengo que|necesito|hay que|debo) (.+)$/;

export function understandLocally({ text, today, tasks, projects = [], habits = [], routines = [], focus }: Input): Understood {
  const result: Understood = { urgent_help: false, emotion: "none", reply: "", new_items: [], task_actions: [], project_actions: [], habit_actions: [], asks_day: null, asks_app: null, asks_item: null, asks_period: null, app_request: null, wants_next: false, hypothetical: null, tone_request: null, energy_request: null, best_time: null, local: { question: null } };
  const act = (intent: TaskIntent, phrase: string, date: string | null = null, more: Partial<Understood["task_actions"][number]> = {}) => {
    const found = mentioned(phrase, tasks).map((task) => task.ref);
    // "Ya está" or "me he atascado", with nothing else, talks about the current task.
    const refs = found.length ? found : focus && !hasSubject(phrase) ? [focus] : [];
    result.task_actions.push({ intent, refs, said: subject(phrase), date, time: null, project: null, repeat: null, value: null, ...more });
    return true;
  };
  const namedProject = (phrase: string) => {
    const found = mentioned(phrase.replace(/\bproyecto\b/gi, ""), projects.map((project) => ({ ...project, title: project.name })));
    return found.length === 1 ? found[0]!.ref : null;
  };
  const known = (phrase: string) => mentioned(phrase, tasks).length > 0 || (!!focus && !hasSubject(phrase));
  const addItems = (idea: string) => { for (const item of organizeLocally(idea, today, "adaptive").items) result.new_items.push(item); };

  const world: HabitWorld = { habits, routines, tasks, today, add: (action) => { result.habit_actions.push(action); return true; } };

  // Each duty goes on its own: one that sounds like a habit must not take the others with it.
  const said = [...text.normalize("NFC").matchAll(/([^\n.!?…;]+(?:\.(?=\S)[^\n.!?…;]+)*)([.!?…;]*)/g)].flatMap(([, raw, mark]) => splitDuties(raw!.trim().replace(/^[¿¡]+/, "")).map((part) => [part, mark] as const));
  for (const [raw, mark] of said) {
    const sentence = withoutPauses(raw);
    const flat = plain(sentence);
    if (!flat) continue;
    const about = appQuestion(sentence, flat);
    if (about) { result.asks_app = about.kind; result.asks_item = about.item; result.asks_period = about.period ?? null; continue; }
    const request = appRequest(flat);
    if (request) { result.app_request = request; continue; }
    if (NO_REMINDER.test(flat) && known(sentence.replace(NO_REMINDER_SAID, ""))) { act("remind", sentence.replace(NO_REMINDER_SAID, ""), null, { value: "off" }); continue; }
    if (habitSentence(sentence, flat, world)) continue;
    if (NEXT.test(flat) && !/no se por donde/.test(flat)) { result.wants_next = true; if (READY.test(flat) && result.emotion === "none") result.emotion = "ready"; continue; }
    const asked = flat.match(WHAT_DAY);
    if (asked) {
      const rest = asked[1]!.trim(), named = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"].indexOf(rest.replace(/^(el|este) /, ""));
      const day = !rest || /^hoy/.test(rest) ? today : named >= 0 ? nextWeekday(addDays(today, -1), named) : readWhen(rest, today).day;
      if (day) { result.asks_day = day; continue; }
    }
    if (MEMORY.test(flat)) { result.local!.question = "memory"; continue; }
    if (DIRECT.test(flat) && flat.length < 60) { result.tone_request = "direct"; continue; }
    if (WARM.test(flat) && flat.length < 60) { result.tone_request = "supportive"; continue; }
    const fresh = flat.match(NEW_PROJECT);
    if (fresh) { result.project_actions.push({ intent: "create", ref: null, name: capitalize(sentence.slice(sentence.length - fresh[1]!.length)) }); continue; }
    const verb = PROJECT_VERBS.find(([re]) => re.test(flat));
    if (verb) {
      const rest = sentence.slice(flat.match(verb[0])![0].length), ref = namedProject(rest);
      if (ref && (verb[1] === "pause" || verb[1] === "resume" || !mentioned(rest, tasks).length) || /\bproyecto\b/.test(flat)) { result.project_actions.push({ intent: verb[1], ref, name: capitalize(rest.replace(/^\s*(?:el |la )?(?:proyecto )?(?:de |del )?/i, "")) }); continue; }
    }
    const rule = readRepeat(flat);
    if (rule && known(sentence.slice(0, rule.at))) { act("repeat", sentence.slice(0, rule.at).replace(/^\s*repite\w*/i, ""), null, { repeat: rule.repeat }); continue; }
    if (/^(ya no|deja de) repit\w*|^deja de repetir/.test(flat) && known(flat)) { act("repeat", sentence.replace(/^.*?repet?i\w*/i, "")); continue; }
    if (OFF_CALENDAR.test(flat) && known(sentence)) { act("unplan", sentence.replace(/(del|de el) calendario/i, "").replace(/^\S+/, "")); continue; }
    const put = flat.match(ASSIGN);
    const target = put && namedProject(put[2]!);
    if (put && target) {
      const from = flat.indexOf(put[1]!), phrase = sentence.slice(from, from + put[1]!.length);
      if (mentioned(phrase, tasks).length) act("assign", phrase, null, { project: target });
      else { const start = result.new_items.length; addItems(`tengo que ${phrase.replace(/^\s*lo de (?=\p{L}+(?:ar|er|ir)(?:me|lo|la|se)?\b)/iu, "")}`); for (const item of result.new_items.slice(start)) Object.assign(item, { project: target, unclear: false }); }
      continue;
    }
    if (PLAN.test(flat)) {
      const phrase = sentence.slice(flat.match(PLAN)![0].length), { day, time, rest } = when(phrase, today);
      if (day && known(rest)) { act("plan", rest, day, { time }); continue; }
      if (day) { const start = result.new_items.length; addItems(`tengo que ${rest}`); for (const item of result.new_items.slice(start)) Object.assign(item, { deadline: day, deadline_explicit: true, time, date_kind: item.date_kind === "appointment" ? "appointment" : "plan" }); continue; }
    }
    if (START.test(flat) && known(sentence)) { act("start", sentence.replace(/^.*?\bcon\b/i, "")); result.emotion = "ready"; continue; }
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
      if (habitIdea(idea, said, world, { done: DONE.test(said) && !NOT_DONE_VERBS.test(said.match(DONE)![1]!), partial: PARTIAL.test(said), notYet: NOT_YET.test(said), stuck: STUCK.test(said) })) continue;
      if (STUCK.test(said) && !/por donde empezar|puedo con (todo|nada|tanto)/.test(said)) { result.emotion = "stuck"; if (known(idea) || hasSubject(idea)) act("obstacle", idea); continue; }
      if (FEELING.test(said)) { result.emotion = "overwhelmed"; continue; }
      if (READY.test(said) && said.length < 25) { result.emotion = "ready"; result.wants_next = true; continue; }
      if (NOT_YET.test(said) && !PARTIAL.test(said) && act("still_open", idea)) continue;
      if (PARTIAL.test(said) && !isOwed(said) && /\b(he|hemos|llevo|tengo|esta)\b/.test(said) && act("progress", idea)) continue;
      const done = said.match(DONE);
      if ((done && !NOT_DONE_VERBS.test(done[1]!)) || DONE_SHORT.test(said)) { act("complete", idea); continue; }
      if (DROP.test(said) && known(idea)) { act("archive", idea); continue; }
      if (MOVE.test(said) && !isInfinitive(said.match(/^[a-z]+/)?.[0]) && known(idea)) { const { rest, time } = when(idea, today); act("change_date", rest, day, { time }); continue; }
      if (SPLIT.test(said) && known(idea)) { act("decompose", idea); continue; }
      if (MAYBE.test(said)) { result.hypothetical = capitalize(idea); continue; }

      if (VAGUE.test(said) && !known(idea)) {
        const { day, rest } = when(idea, today);
        const [item] = organizeLocally(`tengo que ${rest}`, today, "adaptive").items;
        if (item) result.new_items.push({ ...item, title: capitalize(rest.replace(/^(tengo|está|falta|queda) /i, "")), deadline: day, deadline_explicit: true, unclear: true, project: namedProject(rest) });
        continue;
      }

      const wanted = said.match(REMIND);
      // About a task that already exists, the reminder goes there.
      if (wanted) { const { day, time, rest } = when(idea.slice(wanted[0].length), today); if (mentioned(rest, tasks).length) { act("remind", rest, day, { time }); continue; } }
      const reminder = wanted, note = said.match(NOTE_DOWN), pressing = said.match(PRESSING);
      const body = reminder ? idea.slice(reminder[0].length) : note ? idea.slice(note[0].length) : pressing ? idea.slice(pressing[0].length) : idea;
      const before = result.new_items.length;
      addItems(reminder || note || pressing ? `tengo que ${body}` : body);
      const added = result.new_items.slice(before);
      if (pressing) for (const item of added) item.priority = 3;
      if (reminder) {
        for (const item of added) {
          if (item.type !== "task") continue;
          item.remind = { day: item.deadline, time: item.time };
          // "El jueves" says when to be told. "Para el jueves" or an appointment is about the thing itself.
          if (item.date_kind === "appointment") item.remind = null;
          else if (!/\b(antes del?|para) (el |la |manana|hoy|pasado)/.test(said)) Object.assign(item, { deadline: null, time: null, date_kind: "deadline", deadline_explicit: false });
          else item.remind = { day: null, time: null };
        }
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

const NO_REMINDER = /^(?:ya no (?:me )?(?:avises|recuerdes)|(?:no me avises|no me recuerdes)(?: mas)?|quita(?:me)?(?: el| la)? (?:aviso|recordatorio|alarma)) (?:de |del |lo de |lo del )?/, NO_REMINDER_SAID = /^\s*(?:ya no (?:me )?(?:avises|recuerdes)|no me (?:avises|recuerdes)(?: más)?|quita(?:me)?(?: el| la)? (?:aviso|recordatorio|alarma)) (?:de |del )?/i;
const PLACES_SAID: [RegExp, NonNullable<Understood["app_request"]>][] = [
  [/\b(que recuerdas|lo que recuerdas|la memoria|lo que sabes de mi)\b/, "open_memory"], [/\b(avis\w+|notificacion\w*|recordatorios|horario tranquilo|silencio|repasos?)\b/, "open_notices"], [/\b(tema|colou?r\w*|letra|texto|modo oscuro|apariencia|inicio|contraste)\b/, "open_look"],
  [/\b(nombre|foto|zona horaria|hora local|formato|fecha)\b/, "open_about"], [/\b(horario|dias de trabajo|energia|calendario|duracion)\b/, "open_time"], [/\b(tono|asistente|como me hablas|lo que haces solo|permisos?)\b/, "open_assistant"],
  [/\b(ajolote|puntos|sonido|celebraciones|logros)\b/, "open_pet"], [/\b(copia|datos|privacidad)\b/, "open_data"], [/\bhabitos?\b/, "open_habits"],
];
/** Only sentences about the app itself. "Silenciar el grupo" or "cambiar el tema de la reunión" are the user's things. */
function appRequest(flat: string): Understood["app_request"] {
  if (/^(pon(me|lo|la)?|activa|usa|quiero|cambia(lo|me)?( a)?|pasa(lo)?( a)?) (el |la |un )?(tema|modo|apariencia) (en )?(oscur|nocturn|noche)\w*$/.test(flat)) return "theme_dark";
  if (/^(pon(me|lo|la)?|activa|usa|quiero|vuelve al?|cambia(lo|me)?( a)?|pasa(lo)?( a)?) (el |la |un )?(tema|modo|apariencia) (en )?(clar|dia)\w*$|^quita (el )?(tema|modo) oscuro$/.test(flat)) return "theme_light";
  if (/^(pon|usa) (el )?tema (como|del|de mi) (el |mi )?(dispositivo|movil|ordenador|sistema)( .*)?$/.test(flat)) return "theme_system";
  if (/^(pon(me)?|haz(me)?|quiero|sube|aumenta) (la |el |una )?(letra|texto|tamano de letra)( un poco)?( mas)?( grande)?$/.test(flat) && !/^(pon(me)?|quiero) (la |el )?(letra|texto)$/.test(flat)) return "text_bigger";
  if (/^(pon(me)?|haz(me)?|quiero|baja|reduce) (la |el |una )?(letra|texto|tamano de letra)( un poco)? mas (pequen|chic)\w*$|^(baja|reduce) (la letra|el tamano de letra)$/.test(flat)) return "text_smaller";
  if (/^(pon(me)?|vuelve a) (la )?letra (normal|como antes)$/.test(flat)) return "text_normal";
  const hush = /^(silencia(me)?( los)?( avisos| notificaciones)?|no me avises( de nada)?|no me molestes|calla(te)?( los avisos)?|pausa los avisos|sin avisos)(?: (?:de |durante |por )?(?<rest>.*))?$/.exec(flat);
  if (hush) {
    const rest = (hush.groups!.rest ?? "").trim();
    if (/^((una|1) hora|un rato|ahora)$/.test(rest)) return "silence_hour";
    if (/^(hoy|hasta manana|(por|el resto de) (hoy|dia)|(el )?resto del dia|(esta|la) (tarde|noche))$/.test(rest)) return "silence_tomorrow";
    if (!rest && !/^silencia(me)?$/.test(flat) || /^hasta (que (te |yo )?(lo )?dig\w+|nuevo aviso)$/.test(rest)) return "silence_on";
  }
  if (/^(activa|reactiva|vuelve a activar|pon otra vez) (los )?(avisos|notificaciones)$|^(ya )?puedes (volver a )?avisarme$|^quita el silencio$/.test(flat)) return "silence_off";
  const where = /^(donde|como) (puedo |se )?(cambi\w+|configur\w+|ajust\w+|pong\w+|pon\w+|quit\w+|activ\w+|desactiv\w+|modific\w+|apag\w+|encuentr\w+|veo|esta\w*) (.+)$/.exec(flat) ?? /^(abre|llevame a|ensename) (la |las |el |los )?()(configuracion|ajustes)( .*)?$/.exec(flat);
  if (!where) return null;
  const about = where[0].slice(where[0].indexOf(where[4]!));
  // "Cómo cambio la rueda" is not about the app, so only what the app has counts.
  if (/^(la |las |el |los |mi |mis |tu |lo |que |de )*([a-z]+ ?){1,5}$/.test(about)) return PLACES_SAID.find(([words]) => words.test(about))?.[1] ?? (/configuracion|ajustes/.test(about) ? "open_about" : null);
  return null;
}

const PERIOD_WORDS: [RegExp, NonNullable<Understood["asks_period"]>][] = [[/\bsemana pasada\b/, "semana-pasada"], [/\besta semana\b/, "semana"], [/\bmes pasado\b/, "mes-pasado"], [/\beste mes\b/, "mes"], [/\b(3|tres) (ultimos )?meses\b|\btrimestre\b/, "3-meses"], [/\b(6|seis) (ultimos )?meses\b/, "6-meses"], [/\beste ano\b/, "ano"]];
const periodSaid = (flat: string) => PERIOD_WORDS.find(([words]) => words.test(flat))?.[1] ?? null;
/** Questions about what the records show. Only complete ones: "¿qué tareas tengo?" is another thing. */
function analysisQuestion(flat: string): (typeof ANALYSIS_QUESTIONS)[number] | null {
  if (/^como (puedo |podria )?(organizar|organizo|planificar|planifico|preparar|preparo)(me)? (mejor )?(mi |la )?(proxima semana|semana que viene|semana proxima)( mejor)?\b/.test(flat)) return "next_week";
  if (/^(que (puedo|podria) aprender|que me dicen|que dicen|que (se )?puede aprender) (de |en )?(mis|las) (estadisticas|datos|registros)\b|^que patrones (tengo|ves|hay)\b/.test(flat)) return "learn";
  if (/^que (ha cambiado|cambios hay) (en|con) (mis|las|mi) rutinas?\b|^como han cambiado mis rutinas\b/.test(flat)) return "routines_change";
  if (/^que habitos (estoy manteniendo|mantengo|llevo|me salen|estoy llevando)\b/.test(flat)) return "habits_kept";
  if (/^(que (tipo de )?(tareas|cosas)|que) (suelo|tiendo a) (posponer|aplazar|dejar para (luego|despues|mas tarde))\b|^que (tipo de )?(tareas|cosas) (pospongo|aplazo)\b/.test(flat)) return "postponed";
  if (/^(en que momento( del dia)?|cuando|a que hora(s)?) (suelo )?(avanzo|avanzar|me cunde|rindo|hago)( mas| mejor)\b/.test(flat)) return "best_time";
  if (/^(estoy calculando|calculo) bien (el tiempo|los tiempos|cuanto)\b|^(suelo )?(tardo|tardar) mas de lo (previsto|que calculo|que creo)\b/.test(flat)) return "estimates";
  if (/^que proyectos? (llevan?|tengo|estan?) (mas tiempo |mucho tiempo |tiempo )?(parad\w+|quiet\w+|sin (mover|tocar|avanzar))\b/.test(flat)) return "quiet_projects";
  if (/^como (ha sido|va|ha ido|fue) (mi progreso|mi avance|el mes|mi mes|este mes|el ano|mi ano)\b|^(que|cuanto) (he|llevo) (avanzado|hecho) (en |durante )?(este (mes|ano)|el mes pasado|la semana pasada|(los |en los )?ultimos)\b|^(que tal|como) (me )?(fue|ha ido) (la semana pasada|(el|este) mes( pasado)?|(el|este) ano)\b/.test(flat)) return "progress";
  return null;
}
/** Questions about the axolotl's side of the app. Asking to be given points only explains how they arrive. */
function appQuestion(sentence: string, flat: string): { kind: NonNullable<Understood["asks_app"]>; item: string | null; period?: Understood["asks_period"] } | null {
  const analysis = analysisQuestion(flat);
  if (analysis) return { kind: analysis, item: null, period: periodSaid(flat) };
  const is = (kind: NonNullable<Understood["asks_app"]>, item: string | null = null) => ({ kind, item });
  if (/^(por favor )?(ponme|dame|sumame|anademe|regalame|quitame|subeme|desbloquea(me)?|pon|suma|anade) .*\b(puntos?|(de|el|al) nivel|logros?)\b/.test(flat)) return is("how");
  if (/\b(subir|subo|pasar|paso) (de|al) (siguiente )?nivel\b/.test(flat) && /^(que|como|cuanto|cuando)\b/.test(flat)) return is("level");
  if (/^como (se )?(gan|consig|funciona|sum)\w* (los |mas )?(puntos|niveles)\b|^(por|con) que (me )?dan? puntos\b|^para que (sirven|son) los (puntos|niveles)\b/.test(flat)) return is("how");
  if (/^(cuantos puntos (llevo|tengo|he ganado)|en que nivel (estoy|voy)|que nivel (tengo|soy|llevo)|cuales son mis puntos)\b/.test(flat)) return is("points");
  if (/^((que|cuantos|cuales) (son )?(mis )?logros\b|(ensename|dime) (mis |los )?logros\b)/.test(flat)) return is("achievements");
  if (/^(que|cuanto) (es lo que )?(he|llevo) (avanzado|hecho|conseguido|logrado|adelantado|terminado) (en |durante )?(esta semana|estos dias|ultimamente)\b/.test(flat) || /^como (ha ido|va) (la|mi) semana\b/.test(flat)) return is("week");
  const item = flat.match(/^como (?:consigo|se consigue|puedo conseguir|desbloqueo|obtengo|llega) (?:el logro (?:de )?|el |la |los |las |un |una )?(.+)$/);
  // Any other "cómo consigo…" is about life, so only what the room really has counts.
  if (item && appItem(item[1]!)) return is("item", sentence.slice(sentence.length - item[1]!.length));
  return null;
}

const WEEK = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
/** "cada lunes y jueves", "cada 3 días", "el día 5 de cada mes". */
export function readRepeat(flat: string): { repeat: Repeat; at: number } | null {
  const none = { days: [], every: 1, monthDay: 1 };
  const month = flat.match(/\b(?:el )?(?:dia )?(\d{1,2}) de cada mes\b/);
  if (month && Number(month[1]) >= 1 && Number(month[1]) <= 31) return { at: month.index!, repeat: { ...none, kind: "monthly", monthDay: Number(month[1]) } };
  const NUMBERS = ["", "", "dos", "tres", "cuatro", "cinco", "seis"], count = (word: string) => Number(word) || NUMBERS.indexOf(word);
  const months = flat.match(/\b(?:el (?:dia )?(\d{1,2}),? )?(?:una vez )?cada (\d{1,2}|dos|tres|cuatro|cinco|seis) meses\b/);
  if (months && Number(months[1]) >= 1 && Number(months[1]) <= 31 && count(months[2]!) > 1) return { at: months.index!, repeat: { ...none, kind: "monthly", monthDay: Number(months[1]), each: Math.min(24, count(months[2]!)) } };
  const weeks = flat.match(/\b(?:(?:el|los) (domingo|lunes|martes|miercoles|jueves|viernes|sabado)s?,? )?(?:una vez )?cada (\d{1,2}|dos|tres|cuatro|cinco|seis) semanas(?:,? (?:el|los) (domingo|lunes|martes|miercoles|jueves|viernes|sabado)s?)?\b/);
  if (weeks && (weeks[1] ?? weeks[3]) && count(weeks[2]!) > 1) return { at: weeks.index!, repeat: { ...none, kind: "weekdays", days: [WEEK.indexOf((weeks[1] ?? weeks[3])!)], each: Math.min(26, count(weeks[2]!)) } };
  const every = flat.match(/\bcada (\d{1,3}) dias\b/);
  if (every && Number(every[1]) > 0) return { at: every.index!, repeat: { ...none, kind: "every", every: Number(every[1]) } };
  if (/\b(cada dia|todos los dias)\b/.test(flat)) return { at: flat.search(/\b(cada dia|todos los dias)\b/), repeat: { ...none, kind: "weekdays", days: [0, 1, 2, 3, 4, 5, 6] } };
  const week = flat.match(/\b(?:cada|todos los|los) ((?:(?:domingo|lunes|martes|miercoles|jueves|viernes|sabado)s?(?:, | y )?)+)/);
  if (week) return { at: week.index!, repeat: { ...none, kind: "weekdays", days: WEEK.flatMap((name, day) => (week[1]!.includes(name) ? [day] : [])) } };
  return null;
}

/** Same as `readWhen`, plus vague references that only make sense when moving something. */
function when(idea: string, today: string): { day: string | null; time: string | null; rest: string } {
  const flat = plain(idea);
  const vague = flat.match(/\b(?:para |a )?(?:la semana que viene|la proxima semana|(?:este|el) (?:finde|fin de semana))\b/);
  if (!vague) return readWhen(idea, today);
  const day = /fin/.test(vague[0]) ? addDays(today, (6 - weekday(today) + 7) % 7 || 7) : nextMonday(today);
  const { time, rest } = readWhen(idea.slice(0, vague.index) + idea.slice(vague.index! + vague[0].length), today);
  return { day, time, rest };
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
