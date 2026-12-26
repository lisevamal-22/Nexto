import { addDays, nextWeekday } from "@/domain/dates";
import { estimate, guessCategory } from "@/domain/steps";
import { isOwed, splitDuties, thingItself, withoutPauses } from "@/domain/spoken";
import { capitalize, plain } from "@/domain/text";
import type { DateKind, ItemType, Tone } from "@/domain/types";
import type { Organized, OrganizedItem } from "./contract";

/** Rule-based organizer for demo mode. Not AI, and the interface says so. */

const NOT_VERBS = new Set("ayer mujer lugar mar bar hogar taller cualquier primer tercer alquiler placer poder deber ser estar haber azucar celular familiar popular militar particular titular escolar militar regular similar par dolar sur super nacer doctor".split(" "));
export const isInfinitive = (word: string | undefined) => !!word && /^[a-z]{2,}(ar|er|ir)(me|te|se|lo|la|le|los|las|les|nos|melo|mela|selo|sela)?$/.test(word) && !NOT_VERBS.has(word);

const CONCERN = /\b(me (preocupa|agobia|angustia|estresa|inquieta|da (mucho |mucha |un poco de )?(miedo|pena|ansiedad|cosa|verguenza|panico))\w*|(estoy|ando|voy) (muy |super |tan |un poco |bastante )?(agobiad|preocupad|nervios|triste|cansad|agotad|estresad|saturad|desbordad|bloquead|fatal|mal)\w*|me siento|tengo (mucho |mucha )?(miedo|ansiedad)|no (puedo mas|llego a todo|doy abasto|se por donde empezar)|me da la sensacion)\b/;
const OBLIGATION = /\b(tengo que|tenemos que|hay que|debo|necesito|me falta|me toca|acordarme de|recordar|que no se me olvide|pendiente)\b/;
const INTENTION = /\b(me gustaria|quiero|querria|quisiera|algun dia|a ver si|deberia|ojala|estaria bien|me apetece|en algun momento|tengo ganas de)\b/;
const PROJECT = /\b(mudanza|mudarme|reforma\w*|oposicion\w*|tfg|tfm|proyecto|boda|(organizar|preparar|planear|planificar) (el|la|un|una|mi|nuestro|las|los) (viaje|fiesta|cumple\w*|vacaciones|comunion|evento))\b/;

const DAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** Splits by sentences first, then by commas and "y" only where a new idea really starts. */
export function splitIdeas(text: string): string[] {
  const source = text.normalize("NFC");
  const ideas: string[] = [];
  for (const sentence of source.split(/\n+|[;!?]+|\.(?=\s|$)|…/).flatMap((part) => splitDuties(withoutPauses(part.trim())))) {
    const flat = plain(sentence);
    const cuts = [0];
    for (const match of flat.matchAll(/,\s*(?:y\s+)?|\s+y\s+|\s+(?:pero|ademas|tambien|luego)\s+|\s+porque\s+(?=tengo que|hay que|debo)/g)) {
      if (startsIdea(flat.slice(match.index + match[0].length))) cuts.push(match.index);
    }
    cuts.forEach((from, index) => {
      const idea = sentence.slice(from, cuts[index + 1]).replace(/^[\s,¿¡\-–•*·]+(?!$)/, "").replace(/[\s,:]+$/, "");
      const clean = withoutPauses(stripLead(withoutPauses(idea)));
      if (/[\p{L}\d]{2}/u.test(clean) && !/^(hola|buenas|buenos dias|gracias|vale|bueno|pues|nada|a ver|si|ay|ah|eh|uf|em+|eso|y nada|nada mas)$/.test(plain(clean))) ideas.push(clean);
    });
  }
  return ideas;
}
function stripLead(idea: string): string {
  const match = plain(idea).match(/^\s*(?:(?:y|e|pero|ademas|tambien|luego|despues|porque|pues|bueno|hoy tengo que(?= ))\s+)+/);
  return (match && !match[0].includes("hoy") ? idea.slice(match[0].length) : idea).trim();
}
function startsIdea(flat: string): boolean {
  const rest = withoutPauses(flat).replace(/^(?:(?:y|pero|ademas|tambien|luego|despues|que|no)\s+)+/, "");
  const head = rest.split(/\s+/).slice(0, 5).join(" ");
  const opens = (re: RegExp) => { const match = head.match(re); return !!match && match.index! <= 6; };
  return /^(ya |tambien |por fin |todavia no |aun no |no )?(lo |la )?(he|hemos|sigo sin) /.test(flat) || /^(no consigo|me cuesta|igual |quiza)/.test(flat) || isInfinitive(rest.match(/^[a-z]+/)?.[0]) || opens(CONCERN) || opens(OBLIGATION) || isOwed(head) || opens(INTENTION) || /^(la |el |un |una |mi )?(mudanza|cita|reunion|dentista|medico)\b/.test(rest);
}

/** Things that happen at a fixed time, whatever the user does. */
const FIXED = /^(?:ir (?:al?|a la) )?(?:tengo )?(?:la |el |una? |mi )?(?:cita|reunion|medic|dentista|fisio|psicolog|consulta|clase|entrevista|comida|cena|quedada|quedar|vuelo|tren|concierto|revision|analisis|boda|funeral|examen)/;
/** What a date means: "para el jueves" is a limit, "el jueves a las 10" is a plan. A bare day stays as a limit. */
export function dateKind(idea: string, title: string, time: string | null): DateKind {
  if (!time) return "deadline";
  if (FIXED.test(plain(title))) return "appointment";
  return /\b(antes del?|hasta|para) (el|las?|hoy|manana|pasado)\b/.test(plain(idea)) ? "deadline" : "plan";
}

interface When { day: string | null; time: string | null; rest: string }
export function readWhen(idea: string, today: string): When {
  let rest = idea;
  let day: string | null = null;
  let time: string | null = null;
  const take = (re: RegExp) => {
    const match = plain(rest).match(re);
    if (match) rest = `${rest.slice(0, match.index)} ${rest.slice(match.index! + match[0].length)}`;
    return match;
  };
  const clock = take(/\ba las? (\d{1,2})(?:[:.](\d{2})| y (media|cuarto))?(?: ?h)?(?: de la (manana|tarde|noche))?(?![\d:])/);
  if (clock) {
    let hour = Number(clock[1]);
    const minutes = clock[2] ?? (clock[3] === "media" ? "30" : clock[3] === "cuarto" ? "15" : "00");
    if (hour < 12 && (clock[4] === "tarde" || clock[4] === "noche" || (!clock[4] && hour < 8))) hour += 12;
    if (hour < 24 && Number(minutes) < 60) time = `${String(hour).padStart(2, "0")}:${minutes}`;
  }
  const lead = "(?:(?:para|antes de|hasta|desde) ?)?";
  if (take(new RegExp(`\\b${lead}pasado manana\\b`))) day = addDays(today, 2);
  else if (take(new RegExp(`(?<!\\b(?:la|de|por|cada|una) )\\b${lead}manana\\b(?: por la (?:manana|tarde|noche))?`))) day = addDays(today, 1);
  else if (take(new RegExp(`\\b${lead}(?:hoy(?: mismo)?|esta (?:tarde|noche|manana))\\b`))) day = today;
  else {
    const dated = take(new RegExp(`\\b(?:(?:para|antes|hasta) )?(?:el|del|al) (?:dia )?(\\d{1,2}) de (${MONTHS.join("|")})\\b`));
    const numbered = !dated && take(/\b(?:(?:para|antes|hasta) )?(?:el|del|al) dia (\d{1,2})\b/);
    const named = !dated && !numbered && take(new RegExp(`\\b(?:(?:para|antes de?|hasta) ?)?(?:el |l |al )(?:proximo )?(${DAYS.join("|")})(?: que viene)?(?: por la (?:manana|tarde|noche))?\\b`));
    if (dated) day = futureDate(today, Number(dated[1]), MONTHS.indexOf(dated[2]!));
    else if (numbered) day = futureDate(today, Number(numbered[1]), null);
    else if (named) day = nextWeekday(today, DAYS.indexOf(named[1]!));
  }
  if (time && !day) day = today;
  return { day, time, rest: rest.replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").trim() };
}
function futureDate(today: string, date: number, month: number | null): string | null {
  let year = Number(today.slice(0, 4));
  let current = month ?? Number(today.slice(5, 7)) - 1;
  for (let tries = 0; tries < 13; tries++) {
    const value = new Date(Date.UTC(year, current, date));
    const day = value.toISOString().slice(0, 10);
    if (value.getUTCDate() === date && day >= today) return day;
    if (month === null) { if (++current > 11) { current = 0; year++; } } else year++;
  }
  return null;
}

function classify(idea: string, dated: boolean): ItemType {
  const flat = plain(idea);
  if (CONCERN.test(flat)) return "concern";
  if (PROJECT.test(flat)) return "project";
  if (/^(?:ya )?no (?:tengo que|tenemos que|hay que|necesito|debo)\b(?! olvid)|^no se si\b/.test(flat)) return "info";
  if (OBLIGATION.test(flat) || (isOwed(flat) && isInfinitive(plain(thingItself(idea)).match(/^[a-z]+/)?.[0]))) return "task";
  if (INTENTION.test(flat)) return dated ? "task" : "intention";
  return dated || isInfinitive(flat.match(/^[a-z]+/)?.[0]) || /^(cita|reunion)\b/.test(flat) ? "task" : "info";
}
function taskTitle(idea: string): string {
  return capitalize(thingItself(idea).replace(/^[,\s]+|[,\s]+$/g, ""));
}
/** A wish that starts with a verb is kept as the thing itself. "Quiero más calma" stays as it was said. */
function wishTitle(idea: string): string {
  const thing = thingItself(idea);
  return capitalize(isInfinitive(plain(thing).match(/^[a-z]+/)?.[0]) ? thing : idea);
}
function intentionStep(text: string): string {
  const flat = plain(text);
  if (/deporte|gimnasio|correr|yoga|forma/.test(flat)) return "Mira qué día de esta semana tienes 20 minutos libres";
  if (/ingles|idioma|aprender|curso|tocar|leer/.test(flat)) return "Elige un único recurso y déjalo guardado";
  if (/ver a|quedar|llamar|amig|famili|herman/.test(flat)) return "Escríbele un «¿qué tal?», sin plan todavía";
  if (/dormir|descansar|movil/.test(flat)) return "Esta noche, deja el móvil fuera de la cama";
  return "Escribe en una línea cómo sería la versión más pequeña";
}
const PROJECT_STEPS: [RegExp, string[]][] = [
  [/viaje|vacaciones/, ["Decidir fechas aproximadas", "Fijar un presupuesto máximo", "Comparar dos opciones de alojamiento"]],
  [/mudanza|mudar/, ["Hacer una lista por habitaciones", "Pedir un presupuesto de mudanza", "Conseguir cajas"]],
  [/fiesta|cumple|boda|comunion|evento/, ["Escribir la lista de invitados", "Elegir fecha y lugar", "Decidir qué se come"]],
];

function reply(items: OrganizedItem[], tone: Tone): string {
  const count = (type: ItemType) => items.filter((item) => item.type === type).length;
  const tasks = count("task"), concerns = count("concern");
  if (!items.length) return "No he encontrado nada que ordenar ahí. Cuéntamelo con otras palabras, como te salga.";
  const warm = tone === "supportive" || (tone === "adaptive" && concerns > 0);
  const parts: string[] = [];
  if (concerns > 0) parts.push(tone === "direct" ? "La preocupación queda anotada, no como tarea." : "Normal que eso pese; lo dejo anotado y no te lo convierto en tarea.");
  else if (warm) parts.push("Gracias por soltarlo, ya no tienes que sostenerlo todo en la cabeza.");
  if (tasks) parts.push(tasks === 1 ? "He sacado una tarea, con un primer paso corto." : `He sacado ${tasks} tareas, cada una con un primer paso corto.`);
  if (tasks && count("project")) parts.push("También veo un proyecto: tú decides si lo creas.");
  else if (tasks) { /* already said */ }
  else if (count("project")) parts.push("Esto tiene tamaño de proyecto: te propongo por dónde empezar.");
  else parts.push("De aquí no sale nada urgente. Queda guardado.");
  if (warm && tasks > 1 && !count("project")) parts.push("No hace falta hacerlas todas hoy.");
  return parts.slice(0, 3).join(" ");
}

export function organizeLocally(text: string, today: string, tone: Tone): Organized {
  const items = splitIdeas(text).map((idea): OrganizedItem => {
    const when = readWhen(idea, today);
    const type = classify(idea, !!when.day);
    const title = type === "task" ? taskTitle(when.rest) || capitalize(idea) : type === "project" ? taskTitle(idea) || capitalize(idea) : type === "intention" ? wishTitle(idea) : capitalize(idea);
    const guess = estimate(title);
    return {
      type, title,
      category: guessCategory(title),
      priority: /\b(urgente|urgentemente|importante|sin falta|cuanto antes)\b/.test(plain(idea)) ? 3 : 2,
      deadline: type === "task" ? when.day : null,
      deadline_explicit: !!when.day,
      date_kind: dateKind(idea, title, when.time),
      project: null, unclear: false,
      time: type === "task" ? when.time : null,
      estimate_min: guess.minutes, energy: guess.energy, start_difficulty: guess.difficulty,
      first_step: type === "task" ? guess.first.title : type === "intention" ? intentionStep(idea) : null,
      first_step_min: guess.first.minutes,
      project_steps: type === "project" ? PROJECT_STEPS.find(([re]) => re.test(plain(idea)))?.[1] ?? ["Escribir qué tendría que pasar para darlo por hecho", "Apuntar los tres primeros pasos", "Poner una fecha aproximada"] : [],
      remind: null, depends_on: null,
    };
  });
  return { urgent_help: false, reply: reply(items, tone), items };
}
