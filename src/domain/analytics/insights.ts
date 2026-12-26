import { addDays, daysBetween, mondayOf, shortDay, weekday } from "../dates";
import { historyOf, rhythmOf, ruleText } from "../habits";
import { CATEGORIES, type DayPart, type SavedInsight, type Snapshot } from "../types";
import { factsIn, factsOf, type Fact, type Facts, type Span } from "./facts";
import { routineViews } from "./habits";
import { measured, precisionOf, putOff, ratioText } from "./tasks";
import { decimal, median, percent, plainWeekday, plural, WEEKDAYS } from "./words";
import { isTreatment } from "../habits";

/** When something is worth saying. All together, so they can be read and tuned at once. */
export const EVIDENCE = {
  days: 14, records: 10,
  /** Looks at the last weeks, whole ones. */
  weeks: 12, minWeeks: 6, timesUsual: 1.5,
  /** And over the next one, or there would be no single one to name. */
  timesNext: 1.25,
  putOffTasks: 8, putOff: 5, putOffTimes: 1.5,
  measured: 5, off: 0.25,
  smallSteps: 10, smallDays: 21,
  energyDays: 8, smaller: 0.7,
  routineDays: 8, routineWhole: 0.4,
  projectActions: 10, quietDays: 21,
  changeWeeks: 4, change: 1.5,
} as const;

export const GROUPS = ["Progreso", "Hábitos", "Organización", "Tiempo", "Energía", "Proyectos", "Rutinas"] as const;
export type Group = (typeof GROUPS)[number];
export interface Insight {
  key: string; group: Group; title: string; text: string; facts: string[]; span: Span;
  /** It has been seen many times, not just enough. */
  firm: boolean; why: string;
  idea: { text: string; href: string } | null;
  /** Where its data is shown. */
  view: string;
  /** What it says, to know later if it has changed. */
  value: string | number;
}

// --- Telling a pattern from chance ------------------------------------------------

/** With few weeks it asks for much more, so that one exceptional day or plain luck is not enough. */
const needed = (freedom: number) => 3.1 + 14 / freedom;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const variance = (values: number[]) => { const middle = mean(values); return values.reduce((sum, value) => sum + (value - middle) ** 2, 0) / (values.length - 1); };
/** Whether differences measured several times always point the same way. */
export function steady(differences: number[]): boolean {
  if (differences.length < 5) return false;
  const middle = mean(differences), error = Math.sqrt(variance(differences) / differences.length);
  return middle !== 0 && (error === 0 || Math.abs(middle) / error >= needed(differences.length - 1));
}
/** Whether two groups of days really differ. */
export function differ(a: number[], b: number[]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  const error = Math.sqrt(variance(a) / a.length + variance(b) / b.length), gap = Math.abs(mean(a) - mean(b));
  return gap > 0 && (error === 0 || gap / error >= needed(Math.min(a.length, b.length) - 1));
}
/** Whether a proportion stands out from the rest. */
function standsOut(hits: number, total: number, otherHits: number, others: number): boolean {
  const pooled = (hits + otherHits) / (total + others), error = Math.sqrt(pooled * (1 - pooled) * (1 / total + 1 / others));
  return error > 0 && (hits / total - otherHits / others) / error >= 2.9;
}
/** The part of each week that clearly stands out, if it does so week after week. `size` is how long each part lasts. */
function outstanding(weeks: number[][], size: number[]): { index: number; times: number; share: number } | null {
  let best: { index: number; times: number; share: number } | null = null;
  for (let index = 0; index < size.length; index++) {
    if (!size[index]) continue;
    const own = weeks.map((week) => week[index]! / size[index]!), rest = weeks.map((week) => { const others = week.filter((_, other) => other !== index && size[other]); return others.reduce((sum, value) => sum + value, 0) / size.reduce((sum, value, other) => (other === index ? sum : sum + value), 0); });
    const times = mean(own) / (mean(rest) || 1e-9), share = own.filter((value, week) => value > rest[week]!).length / weeks.length;
    if (mean(rest) > 0 && times >= EVIDENCE.timesUsual && share >= 0.5 && steady(own.map((value, week) => value - rest[week]!)) && times > (best?.times ?? 0)) best = { index, times, share };
  }
  if (!best) return null;
  const rate = (index: number) => mean(weeks.map((week) => week[index]!)) / size[index]!, top = best.index;
  return size.every((length, index) => index === top || !length || rate(top) >= EVIDENCE.timesNext * rate(index)) ? best : null;
}

// --- Observations -----------------------------------------------------------------

type Maker = (input: { snapshot: Snapshot; facts: Facts; today: string; weeks: { span: Span; list: Fact[]; count: number } }) => Insight[];
const PART_KEYS = ["morning", "afternoon", "evening"] as const;
const PART_SAY: Record<DayPart, string> = { morning: "por la mañana", afternoon: "por la tarde", evening: "por la noche" };

const weekdays: Maker = ({ snapshot, weeks: { span, list: every, count } }) => {
  // Habits with fixed days would only repeat what the user already decided.
  const fixed = new Set(Object.values(snapshot.habits).filter((habit) => habit.plans.some(({ rule }) => (rule.kind === "weekdays" && rule.days.length < 7) || !!rule.on?.length)).map((habit) => habit.id)), list = every.filter((fact) => !fact.habitId || !fixed.has(fact.habitId));
  if (count < EVIDENCE.minWeeks) return [];
  const table = Array.from({ length: count }, () => [0, 0, 0, 0, 0, 0, 0]);
  for (const fact of list) table[Math.floor(daysBetween(span.from, fact.day) / 7)]![(weekday(fact.day) + 6) % 7]!++;
  const top = outstanding(table, [1, 1, 1, 1, 1, 1, 1]);
  if (!top) return [];
  const name = plainWeekday(top.index), total = table.reduce((sum, week) => sum + week[top.index]!, 0);
  return [{ key: "weekday", group: "Tiempo", title: `Los ${name} concentran más actividad`, text: `En lo que has apuntado, los ${name} avanzas más que otros días. Quizá te sirva dejar para entonces lo que más te cuesta empezar.`, span, value: WEEKDAYS[top.index]!, view: "tiempo", firm: count >= 9,
    facts: [`${decimal(total / count)} avances de media ${top.index < 5 ? `cada ${WEEKDAYS[top.index]}` : `los ${name}`}, y ${decimal((list.length - total) / count / 6)} los demás días`, `Pasó en ${Math.round(top.share * count)} de ${count} semanas`], why: "Se repite semana tras semana, no por un día suelto.", idea: { text: "Ver mi próxima semana", href: "/calendario" } }];
};
const partsOfDay: Maker = ({ weeks: { span, list, count } }) => {
  const timed = list.filter((fact) => fact.part && fact.part !== "night");
  if (count < EVIDENCE.minWeeks || timed.length < EVIDENCE.records) return [];
  const table = Array.from({ length: count }, () => [0, 0, 0]);
  for (const fact of timed) table[Math.floor(daysBetween(span.from, fact.day) / 7)]![PART_KEYS.indexOf(fact.part as DayPart)]!++;
  // Awake hours in each part of the day: eight in the morning would win only for being longer.
  const top = outstanding(table, [6, 6, 4]);
  if (!top) return [];
  const part = PART_KEYS[top.index]!, own = table.reduce((sum, week) => sum + week[top.index]!, 0);
  return [{ key: "daypart", group: "Tiempo", title: `Sueles avanzar más ${PART_SAY[part]}`, text: `Parece que ${PART_SAY[part]} es cuando más cosas marcas. Puede cambiar, y no hace falta que sea siempre así.`, span, value: part, view: "tiempo", firm: count >= 9,
    facts: [`${own} de ${timed.length} avances con hora (${percent(own, timed.length)} %)`, `Pasó en ${Math.round(top.share * count)} de ${count} semanas`], why: "Se repite semana tras semana, contando lo que dura cada parte del día.", idea: null }];
};
const putOffAreas: Maker = ({ snapshot, facts, today }) => {
  const span = { from: addDays(today, -7 * EVIDENCE.weeks), to: today }, list = putOff({ snapshot, facts }, span);
  const all = list.reduce((sum, put) => ({ postponed: sum.postponed + put.postponed, open: sum.open + put.open }), { postponed: 0, open: 0 });
  return list.flatMap((put): Insight[] => {
    const others = { postponed: all.postponed - put.postponed, open: all.open - put.open };
    if (put.open < EVIDENCE.putOffTasks || put.postponed < EVIDENCE.putOff || others.open < EVIDENCE.putOffTasks || put.postponed / put.open < EVIDENCE.putOffTimes * (others.postponed / others.open) || !standsOut(put.postponed, put.open, others.postponed, others.open)) return [];
    return [{ key: `putoff:${put.category}`, group: "Organización", title: `Lo de ${put.category} suele esperar`, text: `Las tareas de ${put.category} las dejas para luego más a menudo que las demás. Quizá te ayude que el primer paso sea muy pequeño.`, span, value: percent(put.postponed, put.open), view: "tareas", firm: put.postponed >= EVIDENCE.putOff * 2,
      facts: [`${put.postponed} de ${put.open} tareas de ${put.category}`, `${others.postponed} de ${others.open} en el resto`], why: "La diferencia con las otras áreas es clara.", idea: { text: "Ver esas tareas", href: "/tareas" } }];
  });
};
const estimates: Maker = ({ snapshot, facts, today }) => {
  const span = { from: addDays(today, -182), to: today }, { list } = measured({ snapshot, facts }, span);
  return CATEGORIES.flatMap((category): Insight[] => {
    const own = list.filter((item) => item.category === category && item.by !== "unknown"), mine = own.filter((item) => item.by === "user");
    // The user's own estimates and the app's never mix.
    for (const [by, items] of [["user", mine], ["assistant", own.filter((item) => item.by === "assistant")]] as const) {
      const { ratio, estimate, actual } = precisionOf(category, items);
      if (items.length < EVIDENCE.measured || Math.abs(ratio - 1) < EVIDENCE.off - 1e-9 || !steady(items.map((item) => Math.log(item.ratio)))) continue;
      return [{ key: `estimate:${category}`, group: "Tiempo", title: `Lo de ${category} te lleva ${ratio > 1 ? "más" : "menos"} de lo previsto`, text: `Las tareas de ${category} que has medido duran ${ratioText(ratio)}. ${by === "user" ? "Quizá te sirva" : "La estimación la puse yo, así que quizá sirva"} partir de unos ${Math.max(5, Math.round(actual / 5) * 5)} minutos.`, span, value: Math.round(ratio * 100), view: "tareas", firm: items.length >= EVIDENCE.measured * 2,
        facts: [`${items.length} tareas medidas`, `Previsto: ${Math.round(estimate)} min. Real: ${Math.round(actual)} min`], why: "Casi todas las medidas van en la misma dirección.", idea: null }];
    }
    return [];
  });
};
const smallSteps: Maker = ({ snapshot, facts, today }) => {
  const span = { from: addDays(today, -EVIDENCE.smallDays + 1), to: today }, list = factsIn(facts, span);
  const steps = list.filter((fact) => fact.kind === "step" && fact.taskId && !snapshot.tasks[fact.taskId]?.completedAt).length, tasks = list.filter((fact) => fact.kind === "task").length;
  if (steps < EVIDENCE.smallSteps || steps <= tasks) return [];
  return [{ key: "small", group: "Progreso", title: "Los pasos pequeños te están haciendo avanzar", text: "En las últimas tres semanas has avanzado más con pasos sueltos que terminando tareas enteras. Dividir otras tareas grandes podría ayudarte a seguir en marcha.", span, value: "steps", view: "tareas", firm: steps >= EVIDENCE.smallSteps * 2,
    facts: [`${plural(steps, "paso", "pasos")} en tareas que siguen abiertas`, plural(tasks, "tarea terminada", "tareas terminadas")], why: "Ese avance no se ve si solo miras lo terminado.", idea: { text: "Elegir una para dividir", href: "/tareas" } }];
};
const lowEnergy: Maker = ({ facts, today }) => {
  const span = { from: addDays(today, -7 * EVIDENCE.weeks), to: today }, list = factsIn(facts, span).filter((fact) => fact.kind === "step" && fact.size && fact.energy);
  const byDay = (low: boolean) => { const days = new Map<string, number[]>(); for (const fact of list) if ((fact.energy === "low") === low) days.set(fact.day, [...(days.get(fact.day) ?? []), fact.size!]); return [...days.values()].map((sizes) => median(sizes)!); };
  const low = byDay(true), rest = byDay(false);
  if (low.length < EVIDENCE.energyDays || rest.length < EVIDENCE.energyDays) return [];
  const a = median(low)!, b = median(rest)!;
  if (a > b * EVIDENCE.smaller || !differ(low, rest)) return [];
  return [{ key: "energy-size", group: "Energía", title: "Con poca energía te van mejor los pasos cortos", text: "Los días que dices tener la energía baja, los pasos que haces son más pequeños. Podría existir una relación, y siguen siendo avances.", span, value: Math.round((a / b) * 100), view: "tiempo", firm: low.length >= EVIDENCE.energyDays * 2,
    facts: [`Con energía baja: pasos de unos ${Math.round(a)} min, en ${low.length} días`, `Con más energía: de unos ${Math.round(b)} min, en ${rest.length} días`], why: "Es bastante distinto de los demás días.", idea: null }];
};
const rhythms: Maker = ({ snapshot, today }) => Object.values(snapshot.habits).filter((habit) => !habit.example && habit.status === "active").flatMap((habit): Insight[] => {
  const history = historyOf(snapshot.habitLogs, habit.id), { offer, total, perWeek, interval } = rhythmOf(habit, history, today);
  if (!offer) return [];
  const real = offer.kind === "every" ? `cada ${offer.every} días` : perWeek !== null ? `${decimal(perWeek)} ${perWeek === 1 ? "vez" : "veces"} por semana` : `cada ${interval} días`;
  return [{ key: `rhythm:${habit.id}`, group: "Hábitos", title: `«${habit.name}» tiene su propio ritmo`, text: `Lo habitual es que salga ${real}. Si te encaja, puedes ajustar la frecuencia a lo que ya haces.`, span: { from: history[0]!.day, to: today }, value: ruleText(offer), view: "habitos", firm: total >= 20,
    facts: [`Elegiste: ${ruleText(habit.plans.at(-1)!.rule).toLowerCase()}`, `Real: ${real}, en ${plural(total, "vez", "veces")}`], why: "Hay registros suficientes y la diferencia se mantiene.", idea: { text: "Abrir el hábito", href: `/habitos/${habit.id}` } }];
});
const routines: Maker = ({ snapshot, today }) => {
  const span = { from: addDays(today, -7 * EVIDENCE.weeks), to: today };
  return routineViews({ snapshot, period: span }).flatMap(({ routine, days, whole, steps, done, total }): Insight[] => {
    const usual = steps.filter((step) => !step.treatment && step.days >= EVIDENCE.routineDays).sort((a, b) => b.done / b.days - a.done / a.days)[0];
    if (days.length < EVIDENCE.routineDays || whole / days.length >= EVIDENCE.routineWhole || !usual || total < 2) return [];
    return [{ key: `routine:${routine.id}`, group: "Rutinas", title: `«${routine.name}» suele salir por partes`, text: `Lo habitual son ${done} de ${total} pasos, y el más frecuente es «${usual.name}». Una versión corta con lo que más haces también es una rutina.`, span, value: `${done}/${total}`, view: "habitos", firm: days.length >= EVIDENCE.routineDays * 2,
      facts: [`Entera ${plural(whole, "día", "días")} de ${days.length}`, `«${usual.name}»: ${usual.done} de ${usual.days} días`], why: "Pasa en la mayoría de los días que la empiezas.", idea: { text: "Abrir la rutina", href: `/habitos/rutina/${routine.id}` } }];
  });
};
const quiet: Maker = ({ snapshot, facts, today }) => Object.values(snapshot.projects).filter((project) => project.status === "active" && !project.example).flatMap((project): Insight[] => {
  const own = facts.list.filter((fact) => fact.projectId === project.id), last = own.at(-1)?.day;
  if (own.length < EVIDENCE.projectActions || !last || daysBetween(last, today) < EVIDENCE.quietDays || !Object.values(snapshot.tasks).some((task) => task.projectId === project.id && !task.completedAt && task.status !== "archived")) return [];
  return [{ key: `quiet:${project.id}`, group: "Proyectos", title: `«${project.name}» está en calma`, text: `Su último movimiento fue el ${shortDay(last)}. Si ahora no toca, ponerlo en pausa quita ruido; si te apetece retomarlo, vale con un paso.`, span: { from: own[0]!.day, to: today }, value: last, view: "tareas", firm: true,
    facts: [`${plural(own.length, "avance", "avances")} en total`, `Último movimiento: ${shortDay(last)}`], why: "Es un proyecto activo con bastante hecho.", idea: { text: "Abrir el proyecto", href: `/tareas/proyecto/${project.id}` } }];
});
const changes: Maker = ({ facts, today, weeks }) => {
  const size = EVIDENCE.changeWeeks, end = addDays(mondayOf(today), -1), from = addDays(end, -7 * size * 2 + 1);
  if (weeks.count < size * 2) return [];
  const counts = Array.from({ length: size * 2 }, () => 0);
  for (const fact of factsIn(facts, { from, to: end })) counts[Math.floor(daysBetween(from, fact.day) / 7)]!++;
  const then = counts.slice(0, size), now = counts.slice(size), a = mean(then), b = mean(now);
  if (a + b < EVIDENCE.records || Math.max(a, b) < EVIDENCE.change * Math.min(a, b) || !differ(then, now)) return [];
  const more = b > a;
  return [{ key: "change", group: "Progreso", title: more ? "Estas semanas te mueves más" : "Estas semanas van más tranquilas", text: more ? "En las últimas cuatro semanas has apuntado bastante más que en las cuatro anteriores. Quizá quieras mirar qué ha cambiado para guardar lo que te ayuda." : "En las últimas cuatro semanas has apuntado menos que en las cuatro anteriores. Puede ser descanso, otra época o que no lo apuntes todo.", span: { from, to: end }, value: more ? "more" : "calm", view: "resumen", firm: false,
    facts: [`Ahora: ${decimal(b)} avances por semana`, `Antes: ${decimal(a)}`], why: "Compara dos tramos enteros de la misma duración.", idea: null }];
};

const MAKERS: Maker[] = [smallSteps, weekdays, estimates, rhythms, lowEnergy, routines, putOffAreas, partsOfDay, changes, quiet];

let last: { snapshot: Snapshot; today: string; all: Insight[] } | null = null;
/** Everything there is evidence for, including what the user has kept or put aside. */
export function allInsights(snapshot: Snapshot, today: string): Insight[] {
  const same = last && last.today === today && (["tasks", "events", "habitLogs", "habits", "routines", "routineLogs", "projects", "rewards"] as const).every((name) => last!.snapshot[name] === snapshot[name]);
  if (!same) last = { snapshot, today, all: work(snapshot, today) };
  return last!.all;
}
function work(snapshot: Snapshot, today: string): Insight[] {
  const facts = factsOf(snapshot);
  if (!facts.first || daysBetween(facts.first, today) < EVIDENCE.days || facts.list.length < EVIDENCE.records) return [];
  const end = addDays(mondayOf(today), -1), start = facts.first === mondayOf(facts.first) ? facts.first : addDays(mondayOf(facts.first), 7);
  const from = [start, addDays(end, -7 * EVIDENCE.weeks + 1)].sort().at(-1)!, count = Math.max(0, Math.round((daysBetween(from, end) + 1) / 7));
  const span = { from, to: end }, weeks = { span, count, list: count ? factsIn(facts, span).filter((fact) => !fact.treatment) : [] };
  return MAKERS.flatMap((make) => make({ snapshot, facts, today, weeks })).filter((item) => !item.key.startsWith("rhythm:") || !isTreatment(snapshot.habits[item.key.slice(7)]?.name ?? ""));
}

/** A dismissed one only comes back when what it says is clearly another thing. */
export function changed(before: string | number, now: string | number): boolean {
  return typeof before === "number" && typeof now === "number" ? Math.abs(now - before) >= Math.max(20, Math.abs(before) * 0.5) : before !== now;
}
export const savedInsights = (snapshot: Snapshot, state: SavedInsight["state"]) => Object.values(snapshot.insights).filter((item) => item.state === state).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
/** The ones to show, varied: first one of each kind. Those kept are shown apart, and those put aside are not. */
export function insightsOf(snapshot: Snapshot, today: string): Insight[] {
  if (snapshot.preferences.me && !snapshot.preferences.me.detectPatterns) return [];
  const records = Object.values(snapshot.insights);
  const open = allInsights(snapshot, today).filter((item) => snapshot.memories[item.key]?.status !== "dismissed" && !records.some((record) => record.key === item.key && !changed(record.value, item.value)));
  // Several habits saying the same thing is one thing said once or twice.
  const alike = new Map<string, number>(), seen = new Set<Group>(), first: Insight[] = [], rest: Insight[] = [];
  for (const item of open.filter(({ key }) => { const kind = key.split(":")[0]!, turn = (alike.get(kind) ?? 0) + 1; alike.set(kind, turn); return turn <= 2; })) (seen.has(item.group) ? rest : first).push((seen.add(item.group), item));
  return [...first, ...rest];
}
