import { addDays, dayOf, isTime, nextWeekday, weekday } from "@/domain/dates";
import { ruleOf, windowFor } from "@/domain/habits";
import { capitalize, plain } from "@/domain/text";
import type { DayPart, HabitRule, Measure } from "@/domain/types";
import { readWhen } from "./local-parser";

/** Reads how often, how much and since when from plain Spanish. Rules, not AI. */

const NUMBER: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, cien: 100 };
const N = `(\\d{1,5}(?:[.,]\\d+)?|${Object.keys(NUMBER).join("|")})`;
const value = (word: string) => NUMBER[word] ?? Number(word.replace(",", "."));
const WEEK = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const DAY = "(?:domingo|lunes|martes|miercoles|jueves|viernes|sabado)s?";
const PARTS: Record<string, DayPart> = { manana: "morning", tarde: "afternoon", noche: "evening" };

export interface Frequency { rule: HabitRule; part: DayPart | null; at: number; length: number; /** Other pieces of the sentence that also say when. */ also?: [at: number, length: number][] }
const clamp = (amount: number, max: number) => Math.min(max, Math.max(1, Math.round(amount)));
/** Each pattern goes before the ones it could be mistaken for. */
const PATTERNS: [RegExp, (match: RegExpMatchArray) => HabitRule | null][] = [
  [/\b(?:solo |solamente )?(?:de lunes a viernes|entre semana|los dias laborables)\b/, () => ruleOf({ kind: "weekdays", days: [1, 2, 3, 4, 5] })],
  [/\b(?:(?:todos )?los (?:fines de semana|findes)|cada (?:finde|fin de semana))\b/, () => ruleOf({ kind: "weekdays", days: [6, 0] })],
  [new RegExp(`\\b${N} ?(?:veces|dias|vez) (?:a|por|cada|en) (?:la )?semana\\b`), (match) => (value(match[1]!) >= 7 ? ruleOf({ kind: "weekdays" }) : ruleOf({ kind: "weekly", times: clamp(value(match[1]!), 7) }))],
  [/\b(?:semanalmente|todas las semanas|cada semana)\b/, () => ruleOf({ kind: "weekly", times: 1 })],
  [new RegExp(`\\b${N} ?(?:veces|dias|vez) (?:al|por|cada) mes\\b`), (match) => (value(match[1]!) === 1 ? ruleOf({ kind: "months", every: 1 }) : windowFor(clamp(30 / value(match[1]!), 31)))],
  [new RegExp(`\\bcada ${N} (?:o|a|u) ${N} dias\\b`), (match) => { const [min, max] = [value(match[1]!), value(match[2]!)].sort((a, b) => a - b) as [number, number]; return ruleOf({ kind: "flexible", min: clamp(min, 365), max: clamp(max, 365) }); }],
  [new RegExp(`\\b(?:una vez )cada ${N} dias\\b`), (match) => { const days = clamp(value(match[1]!), 365); return days >= 5 ? windowFor(days) : ruleOf({ kind: "every", every: days }); }],
  [new RegExp(`\\bcada ${N} dias(?:,? (?:mas o menos|aproximadamente|o asi))\\b`), (match) => windowFor(clamp(value(match[1]!), 365))],
  [new RegExp(`\\bcada ${N} dias\\b`), (match) => ruleOf({ kind: "every", every: clamp(value(match[1]!), 365) })],
  [/\b(?:un dia si y (?:otro|un dia) no|en dias alternos|dia si,? dia no)\b/, () => ruleOf({ kind: "every", every: 2 })],
  [new RegExp(`\\b(?:una vez )?cada ${N} semanas\\b`), (match) => ruleOf({ kind: "weeks", every: clamp(value(match[1]!), 52) })],
  [new RegExp(`\\b(?:una vez )?cada ${N} meses\\b`), (match) => ruleOf({ kind: "months", every: clamp(value(match[1]!), 24) })],
  [/\b(?:(?:el )?(?:dia )?(\d{1,2}) de cada mes)\b/, (match) => ruleOf({ kind: "months", every: 1, monthDay: clamp(value(match[1]!), 31) })],
  [/\b(?:una vez )?(?:cada mes|todos los meses|mensualmente)\b/, () => ruleOf({ kind: "months", every: 1 })],
  [new RegExp(`\\b(?:(?:todos )?los|cada) (${DAY}(?:(?:, | y |, y )${DAY})*)\\b`), (match) => ruleOf({ kind: "weekdays", days: WEEK.flatMap((name, day) => (match[1]!.includes(name) ? [day] : [])) })],
  [/\b(?:cada|todas las) (?:mananas?|tardes?|noches?)\b/, () => ruleOf({ kind: "weekdays" })],
  [/\b(?:(?:una vez )?(?:cada dia|al dia)|todos los dias|a diario|diariamente|diario)\b/, () => ruleOf({ kind: "weekdays" })],
];
const DAYS_SAID = new RegExp(`(?<!\\b(?:desde|hasta|antes de|a partir de)\\s+(?:el |los )?)(?:\\b(?:que )?(?:suelen? ser|son|normalmente|sobre todo|preferiblemente|a poder ser|mejor))?[\\s,]*(?<!\\b(?:desde|hasta|antes de|a partir de)\\s+(?:el |los )?)\\b(?:(?:todos )?los |el |cada )?(${DAY}(?:(?:, | y |, y )(?:los |el )?${DAY})*)\\b`);
const ALTERNATE = /[\s,]*\b(?:un dia si,? (?:y )?(?:otro|un dia) no|en dias alternos|dia si,? (?:y )?dia no)\b/;
const MONTH_DAY = /[\s,]*\b(?:hacia |sobre )?el (?:dia )(\d{1,2})\b(?: del mes)?/;
/** "3 veces por semana, martes, jueves y domingo, un día sí y otro no": the pieces are one rule, not three. */
function together(flat: string, first: Frequency): Frequency {
  const rest = flat.slice(0, first.at) + " ".repeat(first.length) + flat.slice(first.at + first.length), also: [number, number][] = [];
  const take = (re: RegExp) => { const match = rest.match(re); if (match) also.push([match.index!, match[0].length]); return match; };
  const daysIn = (said: string) => WEEK.flatMap((name, day) => (said.includes(name) ? [day] : []));
  let { rule } = first;
  if (rule.kind === "months" && !rule.monthDay) { const day = take(MONTH_DAY); if (day) rule = { ...rule, monthDay: clamp(Number(day[1]), 31) }; }
  else if (rule.kind === "weeks") { const said = take(DAYS_SAID); if (said) rule = { ...rule, on: daysIn(said[1]!).slice(0, 1) }; }
  else if (rule.kind === "weekly") {
    const said = take(DAYS_SAID), on = said ? daysIn(said[1]!) : [], rested = rule.times > 1 && rule.times <= 4 && take(ALTERNATE);
    rule = { ...rule, times: Math.max(rule.times, on.length), ...(on.length ? { on } : {}), ...(rested ? { gap: 2 } : {}) };
  } else if (rule.kind === "weekdays" && rule.days.length > 1 && rule.days.length <= 4 && take(ALTERNATE)) rule = ruleOf({ kind: "weekly", times: rule.days.length, on: rule.days, gap: 2 });
  else if (rule.kind === "every" && rule.every === 2) { const said = take(DAYS_SAID), on = said ? daysIn(said[1]!) : []; if (on.length > 1 && on.length <= 4) rule = ruleOf({ kind: "weekly", times: on.length, on, gap: 2 }); else also.length = 0; }
  return { ...first, rule, also };
}
export function readFrequency(flat: string): Frequency | null {
  for (const [re, build] of PATTERNS) {
    const match = flat.match(re), rule = match && build(match);
    if (!match || !rule) continue;
    const part = match[0].match(/\b(manana|tarde|noche)s?$/);
    return together(flat, { rule, part: part ? PARTS[part[1]!]! : null, at: match.index!, length: match[0].length });
  }
  return null;
}

const UNITS: [RegExp, string][] = [[/^pag/, "páginas"], [/^(min|hora)/, "minutos"], [/^vaso/, "vasos"], [/^(ml|mililitro)/, "ml"], [/^(km|kilometro)/, "km"], [/^paso/, "pasos"], [/^palabra/, "palabras"], [/^capitulo/, "capítulos"], [/^vez|^veces/, "veces"], [/^litro/, "litros"], [/^leccion/, "lecciones"]];
const AMOUNT = new RegExp(`\\b${N} ?(paginas?|pags?|minutos?|mins?|horas?|vasos?|ml|mililitros|km|kilometros?|pasos|palabras|capitulos?|veces|litros?|leccion(?:es)?)\\b`);
export interface Amount { amount: number; unit: string; at: number; length: number }
export function readAmount(flat: string): Amount | null {
  const match = flat.match(AMOUNT);
  if (!match) return null;
  const hours = match[2]!.startsWith("hora");
  return { amount: value(match[1]!) * (hours ? 60 : 1), unit: UNITS.find(([re]) => re.test(match[2]!))![1], at: match.index!, length: match[0].length };
}
/** Whether two ways of naming a unit are the same one. */
export const sameUnit = (a: string, b: string) => { const short = (unit: string) => UNITS.find(([re]) => re.test(plain(unit)))?.[1] ?? plain(unit).replace(/s$/, ""); return short(a) === short(b); };

const cut = (text: string, at: number, length: number) => `${text.slice(0, at)} ${text.slice(at + length)}`;
export interface HabitWords { name: string; rule: HabitRule | null; measure: Measure | null; time: string | null; part: DayPart | null }
/** "Leer 20 páginas 3 veces por semana" → name, frequency and quantity. The rule is null when it was not said. */
export function readHabit(text: string): HabitWords {
  let rest = text.normalize("NFC");
  const frequency = readFrequency(plain(rest));
  // From the end, so the earlier places stay where they were.
  if (frequency) for (const [at, length] of [[frequency.at, frequency.length] as [number, number], ...(frequency.also ?? [])].sort((a, b) => b[0] - a[0])) rest = cut(rest, at, length);
  const clock = plain(rest).match(/\ba las? \d{1,2}(?:[:.]\d{2}| y (?:media|cuarto))?(?: ?h)?(?: de la (?:manana|tarde|noche))?/);
  const time = clock ? readWhen(clock[0], dayOf(new Date())).time : null;
  if (clock && isTime(time)) rest = cut(rest, clock.index!, clock[0].length);
  const moment = plain(rest).match(/\b(?:por|de) la (manana|tarde|noche)\b/);
  if (moment) rest = cut(rest, moment.index!, moment[0].length);
  const amount = readAmount(plain(rest));
  if (amount) rest = cut(rest, amount.at, amount.length);
  const lead = plain(rest).match(/^\s*(?:(?:quiero|querria|me gustaria|voy a|necesito|tengo que|hay que|crea(?:me)?|anade|apunta(?:me)?|nuevo|un|el|habito|de|nuevo|empezar a|intentar)\s*:?\s+)+/);
  if (lead) rest = rest.slice(lead[0].length);
  // Connectors left hanging where something was taken out.
  const name = rest.replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").trim().replace(/^[\s,.:]+|(?:[\s,.:]+|\s+(?:de|del|a|en|y|unos|unas|al|durante))+$/gi, "");
  return { name: capitalize(name).slice(0, 120), rule: frequency?.rule ?? null, measure: amount ? { target: amount.amount, unit: amount.unit } : null, time: isTime(time) ? time : null, part: moment ? PARTS[moment[1]!]! : frequency?.part ?? null };
}

/** The day something already happened: "ayer", "anteayer", "el lunes". Null means today. */
export function readPastDay(flat: string, today: string): string | null {
  if (/\banteayer\b|\bantes de ayer\b/.test(flat)) return addDays(today, -2);
  if (/\bayer\b|\banoche\b/.test(flat)) return addDays(today, -1);
  const named = flat.match(/\bel (domingo|lunes|martes|miercoles|jueves|viernes|sabado)(?: pasado)?\b/);
  return named ? addDays(today, -((weekday(today) - WEEK.indexOf(named[1]!) + 7) % 7 || 7)) : null;
}
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** When a rest ends: "hasta enero", "una semana", "hasta el lunes". */
export function readUntil(flat: string, today: string): string | null {
  const month = flat.match(new RegExp(`\\bhasta (?:el mes de )?(${MONTHS.join("|")})\\b`));
  if (month) { const index = MONTHS.indexOf(month[1]!), year = Number(today.slice(0, 4)) + (index + 1 > Number(today.slice(5, 7)) ? 0 : 1); return `${year}-${String(index + 1).padStart(2, "0")}-01`; }
  const span = flat.match(new RegExp(`\\b${N} (dia|semana|mes)(?:es|s)?\\b`));
  if (span) return addDays(today, Math.round(value(span[1]!)) * { dia: 1, semana: 7, mes: 30 }[span[2] as "dia"]);
  if (/\bla semana que viene\b/.test(flat)) return nextWeekday(today, 1);
  const { day } = readWhen(flat.replace(/^.*?(?=\bhasta\b)/, ""), today);
  return day && day > today ? day : null;
}
/** Things that are practised, as opposed to things that have to be finished. */
export const PRACTICE = /\b(leer|lectura|estudiar|repasar|practicar|aprender|meditar|meditacion|caminar|andar|pasear|correr|nadar|entrenar|ejercicio|deporte|gimnasio|yoga|pilates|estirar\w*|estiramientos|bailar|dibujar|pintar|escribir|tocar|beber|hidratarme|dormir|acostarme|levantarme|despertarme|desayunar|respirar|ducharme|lavarme|cepillarme|skincare|crema|hilo dental|medicacion|pastilla\w*|agradecer|diario|moverme|cocinar|idioma\w*|ingles|frances|aleman|guitarra|piano|descansar)\b/;
/** Things that get finished and come back. */
export const CHORE = /\b(pagar|sacar|limpiar|fregar|barrer|aspirar|comprar|regar|llamar|enviar|mandar|revisar|cambiar|renovar|hacer la (compra|cama|colada)|poner (la|una) lavadora|tender|planchar|basura|alquiler|factura\w*|recibo\w*|informe|reunion)\b/;
