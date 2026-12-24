import { capitalize, mentioned, plain, roots, sharedRoots } from "@/domain/text";
import type { DayPart } from "@/domain/types";
import type { Understood } from "./contract";
import { CHORE, PRACTICE, readAmount, readFrequency, readHabit, readPastDay, readUntil } from "./habit-words";
import { isInfinitive, readWhen } from "./local-parser";

/** What demo mode understands about habits and routines. Whatever it does not catch goes on to the rules for tasks. */

type Ask = Understood["habit_actions"][number];
interface Known { ref: string; title: string }
export interface HabitWorld { habits: Known[]; routines: { ref: string; name: string }[]; tasks: Known[]; today: string; add(action: Ask): boolean }
const blank = (intent: Ask["intent"], over: Partial<Ask> = {}): Ask => ({ intent, refs: [], name: "", frequency: null, amount: null, unit: null, partial: false, date: null, time: null, part: null, steps: [], unsure: false, ...over });

/** The habits a phrase talks about: the ones that share the most with it. */
function about(phrase: string, habits: Known[]): Known[] {
  const scored = habits.map((habit) => ({ habit, score: sharedRoots(phrase, habit.title) / Math.max(1, roots(habit.title).size) })).filter(({ score }) => score >= 0.5);
  const best = Math.max(0, ...scored.map(({ score }) => score));
  return scored.filter(({ score }) => score === best).map(({ habit }) => habit);
}
const partOf = (flat: string): DayPart | null => (/\b(noche|dormir|acostar\w*|cenar)\b/.test(flat) ? "evening" : /\b(manana|mananas|desayun\w*|despert\w*|levantar\w*)\b/.test(flat) ? "morning" : /\b(tarde|comer|mediodia)\b/.test(flat) ? "afternoon" : null);
const list = (text: string) => text.split(/,| y (?=\p{L})/u).map((step) => step.trim().replace(/^(?:y |de )/i, "")).filter((step) => step.length > 1).map(capitalize);

const ROUTINE_NEW = /^(?:(?:puedes |podrias |me )?(?:crea|creame|crear|creas|haz|hazme|hacer|prepara|preparame|monta|montame|nueva|quiero|quiero crear|quiero tener|necesito|ayudame a crear)) (?:una |la )?(?:nueva )?rutina\b ?/;
const PAUSE = /^(?:pausa|pausar|para|congela|aparca|deja descansar|pon en pausa|quiero pausar|descanso de)\b/;
const RESUME = /^(?:reactiva|retoma|retomar|reanuda|vuelvo (?:a|con)|activa|quiero retomar)\b/;
const ARCHIVE = /^(?:archiva|archivar|elimina|borra|quita)\b/;
const NO_MORE = /\bya no (?:quiero|voy a|me interesa)\b/;
const REMIND = /^(?:por favor )?(?:recuerdame|avisame|pon(?:me)? un (?:aviso|recordatorio)|recordatorio)\b/;
const SHOULD = /\b(?:deberia|tendria que|me vendria bien|me convendria|estaria bien|ojala)\b/;
const WHICH = /\bque habitos?\b/;
const CHANGE = /^(?:cambia|cambiar|pon|ponme|pasa|sube|baja|quiero cambiar|mejor|ahora quiero|quiero|que sean?)\b/;
const SKIP = /^(?:hoy (?:no (?:voy a|quiero|me apetece|puedo)|paso de|me salto|no toca)|paso de|me salto|hoy no)\b/;
const EASIER = /\b(?:mas (?:pequen\w+|facil\w*|cort\w+|sencill\w+|ligero)|version(?:es)? (?:minima|pequena|corta)s?|me cuesta|no tengo ganas de)\b/;
const HABIT_WORD = /\bhabitos?\b/;

/** A whole sentence that asks for something about habits. True when it has been dealt with. */
export function habitSentence(sentence: string, flat: string, { habits, routines, tasks, today, add }: HabitWorld): boolean {
  if (WHICH.test(flat)) return add(blank("which_now"));

  const fresh = flat.match(ROUTINE_NEW);
  if (fresh) {
    const rest = sentence.slice(fresh[0].length), at = rest.search(/(?::| con | que (?:tenga|incluya) )/i);
    const name = (at < 0 ? rest : rest.slice(0, at)).replace(/^\s*(?:para|de|llamada|que se llame)\s+(?:la |el )?/i, "").trim();
    return add(blank("routine_create", { name: capitalize(name), part: partOf(flat), steps: at < 0 ? [] : list(rest.slice(at).replace(/^(?::| con | que (?:tenga|incluya) )/i, "")) }));
  }
  if (/\brutina\b/.test(flat) && routines.length) {
    const named = routines.map((routine) => ({ routine, score: sharedRoots(flat, routine.name) + (flat.includes(plain(routine.name)) ? 3 : 0) })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score)[0]?.routine ?? (routines.length === 1 ? routines[0] : undefined);
    const refs = named ? [named.ref] : [];
    // The part before "en la rutina…" names the habits.
    const what = sentence.slice(0, flat.search(/\b(?:a|en|de|del) (?:la |mi )?rutina\b/)).trim();
    const order = plain(what).match(/^(?:pon|mueve|pasa) (.+?) antes (?:de|que) (.+)$/);
    if (order) return add(blank("routine_order", { refs: [...refs, ...about(order[1]!, habits).map(({ ref }) => ref), ...about(order[2]!, habits).map(({ ref }) => ref)] }));
    if (/^(?:anade|mete|pon|incluye|agrega)\w*\b/.test(flat) && what) { const step = what.replace(/^\S+\s+/, ""), known = about(step, habits); return add(blank("routine_add", { refs: [...refs, ...known.map(({ ref }) => ref)], steps: known.length ? [] : list(step), name: named?.name ?? "" })); }
    if (/^(?:quita|saca|elimina)\w*\b/.test(flat) && what) return add(blank("routine_remove", { refs: [...refs, ...about(what, habits).map(({ ref }) => ref)] }));
    const name = named?.name ?? "";
    if (PAUSE.test(flat)) return add(blank("routine_pause", { refs, name }));
    if (RESUME.test(flat)) return add(blank("routine_resume", { refs, name }));
    if (ARCHIVE.test(flat)) return add(blank("routine_archive", { refs, name }));
    if (/\b(?:he hecho|hice|he terminado|termine|he completado|complete)\b/.test(flat)) return add(blank("log", { refs, name, date: readPastDay(flat, today) }));
  }

  const found = about(sentence, habits), refs = found.map(({ ref }) => ref);
  // A task named just as well keeps the sentence, unless it says "hábito".
  const mine = found.length > 0 && (HABIT_WORD.test(flat) || !mentioned(sentence, tasks).some((task) => sharedRoots(sentence, task.title) > sharedRoots(sentence, found[0]!.title)));
  if (mine) {
    if (PAUSE.test(flat)) return add(blank("pause", { refs, date: readUntil(flat, today) }));
    if (RESUME.test(flat)) return add(blank("resume", { refs }));
    if (/^(?:archiva|archivar)\b/.test(flat) || ((ARCHIVE.test(flat) || NO_MORE.test(flat)) && (HABIT_WORD.test(flat) || !mentioned(sentence, tasks).length) && !/\bcalendario\b/.test(flat))) return add(blank("archive", { refs }));
    if (REMIND.test(flat)) return add(blank("remind", { refs, time: readWhen(sentence, today).time }));
    if (SKIP.test(flat)) return add(blank("skip", { refs }));
  }
  if (SHOULD.test(flat) && (PRACTICE.test(flat) || found.length) && !readFrequency(flat)) {
    const rest = sentence.slice(flat.match(new RegExp(`^.*?${SHOULD.source}`))![0].length).replace(/\b(más|mas|un poco|algo de|de vez en cuando|más a menudo)\b/gi, " ").replace(/\s+/g, " ").trim();
    return add(blank("idea", { refs: refs.slice(0, 1), name: capitalize(rest) }));
  }
  const past = /\b(?:he|hemos)\b/.test(flat) || !!readPastDay(flat, today) && /\bayer|anoche/.test(flat);
  const frequency = readFrequency(flat);
  if (frequency && !past) {
    if (mine) return add(blank("frequency", { refs, frequency: frequency.rule }));
    const read = readHabit(sentence), chore = CHORE.test(flat), first = plain(read.name).split(" ")[0];
    const known = mentioned(read.name, tasks);
    // Fixed days for a task that already exists are a repetition of that task.
    if (known.length && (frequency.rule.kind === "weekdays" || frequency.rule.kind === "every") && !HABIT_WORD.test(flat)) return false;
    if (read.name && (HABIT_WORD.test(flat) || PRACTICE.test(flat) || (isInfinitive(first) && (chore || /\b(quiero|me gustaria)\b/.test(flat) || frequency.rule.kind !== "weekdays")))) return add(blank("create", { name: read.name, frequency: frequency.rule, amount: read.measure?.target ?? null, unit: read.measure?.unit ?? null, refs: known.slice(0, 1).map(({ ref }) => ref), unsure: chore && !HABIT_WORD.test(flat) }));
    return false;
  }
  if (mine && !past) {
    const amount = readAmount(flat);
    if (amount && CHANGE.test(flat)) return add(blank("amount", { refs, amount: amount.amount, unit: amount.unit }));
    if (/\bfrecuencia\b/.test(flat)) return add(blank("frequency", { refs }));
    if (EASIER.test(flat)) return add(blank("smaller", { refs }));
  }
  if (/^(?:quiero |crea(?:me)? |nuevo |anade |me gustaria )?(?:un |el )?(?:nuevo )?habito\b/.test(flat) || /\b(?:coger|crear|empezar) el habito\b/.test(flat)) {
    const read = readHabit(sentence.replace(/^.*?h[áa]bito\s*(?:de|:)?\s*/i, ""));
    if (read.name) return add(blank("create", { name: read.name, amount: read.measure?.target ?? null, unit: read.measure?.unit ?? null }));
  }
  return false;
}

/** One idea inside a sentence that says what happened with a habit. */
export function habitIdea(idea: string, said: string, { habits, tasks, today, add }: HabitWorld, seen: { done: boolean; partial: boolean; notYet: boolean; stuck: boolean }): boolean {
  const found = about(idea, habits);
  if (!found.length) return false;
  const refs = found.map(({ ref }) => ref), others = mentioned(idea, tasks);
  // "Leí", "me lavé": the accent tells the past from an order.
  const simple = /(?:^|\s)\p{L}+(?:é|í|imos|amos)(?=\s|$)/iu.test(idea) || /\b(?:ayer|anteayer|anoche)\b/.test(said);
  const inTasks = others.filter((task) => sharedRoots(idea, task.title) > 0).map(({ ref }) => ref);
  if (seen.stuck) return !inTasks.length && add(blank("smaller", { refs }));
  if (seen.notYet && !seen.partial) return !inTasks.length && add(blank("still_open", { refs }));
  if (!seen.done && !simple && !(seen.partial && /\b(he|llevo)\b/.test(said))) return false;
  const amount = readAmount(said);
  return add(blank("log", { refs: [...refs, ...inTasks], name: capitalize(idea), amount: amount?.amount ?? null, unit: amount?.unit ?? null, partial: seen.partial && !amount && !/\bun rato\b/.test(said), date: readPastDay(said, today) }));
}
