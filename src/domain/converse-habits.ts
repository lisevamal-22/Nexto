import type { Understood } from "@/ai/contract";
import { problemWith, versionOf } from "./actions";
import type { Context } from "./converse";
import { clock, dayOf, relativeDay } from "./dates";
import { rankHabits } from "./habit-moves";
import { amountOf, historyOf, isDue, isTreatment, logOn, measureText, nextLog, number, pausedOn, planAt, routineDay, ruleOf, ruleText, sameRule } from "./habits";
import { isOpen } from "./progress";
import { decomposeLocally } from "./steps";
import { capitalize, lowerFirst, plain, sharedRoots } from "./text";
import type { Action, Block, DayPart, DraftItem, Effect, Habit, HabitInput, HabitRule, Measure, Option, Repeat, Routine, Snapshot, Versions } from "./types";

type HabitAsk = Understood["habit_actions"][number];
export interface HabitTurn { actions: Action[]; pending: { text: string; block: Block }[]; said: string[]; undone: string[] }

const choice = (options: Option[]): Block => ({ type: "choice", options, status: "open", chosen: null });
const option = (label: string, effect: Effect): Option => ({ label, effect });
const act = (label: string, action: Action, reply: string) => option(label, { do: "act", action, reply });
const leave = (label: string, text = "Vale, no toco nada.") => option(label, { do: "reply", text });
const COMMON: [string, HabitRule][] = [["Cada día", ruleOf({ kind: "weekdays" })], ["3 veces por semana", ruleOf({ kind: "weekly", times: 3 })], ["Una vez por semana", ruleOf({ kind: "weekly", times: 1 })]];
const STARTERS: Record<DayPart, string[]> = {
  morning: ["Beber un vaso de agua", "Abrir la ventana", "Mirar qué hay hoy"],
  afternoon: ["Recoger la mesa", "Estirar dos minutos", "Mirar qué queda para mañana"],
  evening: ["Dejar la ropa preparada", "Lavarme los dientes", "Dejar el móvil lejos de la cama"],
};
const SAME_UNIT = (a: string, b: string) => { const short = (unit: string) => plain(unit).replace(/e?s$/, ""); return short(a) === short(b) || (short(a).startsWith("min") && short(b).startsWith("min")); };
export function repeatFromRule(rule: HabitRule): Repeat {
  const base = { days: [], monthDay: 1, every: 1 };
  if (rule.kind === "weekdays") return { ...base, kind: "weekdays", days: rule.days };
  if (rule.kind === "months" && rule.monthDay) return { ...base, kind: "monthly", monthDay: rule.monthDay, ...(rule.every > 1 ? { each: rule.every } : {}) };
  if ((rule.kind === "weekly" || rule.kind === "weeks") && rule.on?.length) return { ...base, kind: "weekdays", days: rule.on, ...(rule.kind === "weeks" && rule.every > 1 ? { each: rule.every } : {}) };
  return { ...base, kind: "every", every: rule.kind === "every" ? rule.every : rule.kind === "weekly" ? Math.max(1, Math.round(7 / rule.times)) : rule.kind === "weeks" ? rule.every * 7 : rule.kind === "months" ? Math.min(365, rule.every * 30) : rule.max };
}
function versionsFor(name: string): Versions {
  const steps = decomposeLocally(name), of = (level: "min" | "mid" | "full") => steps.find((step) => step.level === level)?.title;
  return { min: of("min") ?? "Dos minutos y ya", mid: of("mid") ?? "Un rato corto", full: of("full") ?? "Lo que habías pensado" };
}

/** What to do with each thing said about habits. Writing what happened is direct; changing a habit is always asked. */
export function habitTurn(asks: HabitAsk[], context: Context, blank: (id: string) => DraftItem): HabitTurn {
  const { snapshot, now, refs } = context;
  const today = dayOf(now);
  const turn: HabitTurn = { actions: [], pending: [], said: [], undone: [] };
  const ask = (text: string, ...options: Option[]) => { turn.pending.push({ text, block: choice(options) }); };
  const propose = (action: Action, question: string) => {
    const problem = problemWith(action, snapshot, now);
    if (problem) turn.undone.push(problem);
    else turn.pending.push({ text: question, block: { type: "confirm", action, rev: versionOf(action, snapshot), status: "open" } });
  };
  for (const item of asks) {
    const ids = item.refs.flatMap((ref) => refs.get(ref) ?? []);
    const habits = ids.flatMap((id) => snapshot.habits[id] ?? []).filter((habit) => habit.status === "active");
    const routine = ids.flatMap((id) => snapshot.routines[id] ?? []).find((one) => one.status !== "archived");
    const tasks = ids.flatMap((id) => snapshot.tasks[id] ?? []).filter(isOpen);
    const [habit] = habits;
    const measure: Measure | null = item.amount && item.unit ? { target: item.amount, unit: item.unit } : null;
    if (item.intent.startsWith("routine_")) { routineAsk(item, routine, habits, snapshot, turn, ask, propose); continue; }
    switch (item.intent) {
      case "create": create(item, measure, tasks[0]?.id ?? null, context, blank, turn, ask, propose, habit); continue;
      case "idea": {
        const name = capitalize(item.name || "Eso");
        if (habit) { ask(`Ya tienes «${habit.name}», ${lowerFirst(ruleText(planAt(habit, today).rule))}. No hace falta más. ¿Te apetece algo pequeño ahora?`, option("Algo pequeño ahora", { do: "go", href: `/empezar/habito/${habit.id}?minimo` }), leave("Solo pensaba en alto", "Perfecto, se queda en eso.")); continue; }
        ask(`¿Te gustaría que «${lowerFirst(name)}» fuera algo habitual? Se puede empezar por muy poco. No he creado nada.`, act("Una vez por semana", { type: "habit", name, rule: ruleOf({ kind: "weekly", times: 1 }), measure: null, taskId: null }, "Creado, una vez por semana y el día que quieras."), leave("Solo algo pequeño hoy", `Por ejemplo: ${lowerFirst(versionsFor(name).min)}. Con eso basta, y no lo apunto en ningún sitio.`), leave("Solo pensaba en alto", "Perfecto, se queda en eso."));
        continue;
      }
      case "which_now": {
        const [best] = rankHabits({ snapshot, events: [], energy: snapshot.preferences.me?.energy ?? "medium", now });
        if (best) turn.pending.push({ text: `Te iría bien «${best.title}».`, block: { type: "next", taskId: null, habitId: best.id, status: "open" } });
        else turn.said.push(Object.values(snapshot.habits).some((one) => one.status === "active") ? "Ahora mismo no hay ninguno que te toque. Descansar también vale." : "Todavía no tienes hábitos. Puedes contarme algo que te gustaría practicar y cada cuánto.");
        continue;
      }
      case "log": case "skip": log(item, habits, tasks.map((task) => task.id), routine, context, blank, turn, ask); continue;
    }
    if (habits.length > 1) { turn.undone.push(`Puede ser ${new Intl.ListFormat("es-ES", { type: "disjunction" }).format(habits.slice(0, 4).map((one) => `«${one.name}»`))}. Dime cuál y lo cambio.`); continue; }
    if (!habit) { turn.undone.push(`No encuentro ${item.name ? `«${item.name}»` : "ese hábito"} entre tus hábitos.`); continue; }
    const name = `«${habit.name}»`, plan = planAt(habit, today);
    switch (item.intent) {
      case "still_open": ask(`Sin prisa, ${name} sigue ahí.`, option("Hacerlo ahora", { do: "go", href: `/empezar/habito/${habit.id}?minimo` }), ...(isTreatment(habit.name) ? [] : [act("Hoy no", { type: "habit_log", habitId: habit.id, day: today, what: { do: "skip" } }, "Vale, hoy no.")]), leave("Más tarde", "Vale. Cuando quieras.")); break;
      case "frequency": {
        const change = (rule: HabitRule): Action => ({ type: "habit_plan", habitId: habit.id, rule, measure: null });
        const problem = problemWith(change(item.frequency ?? plan.rule), snapshot, now);
        if (problem) turn.undone.push(problem);
        else if (!item.frequency) ask(`Ahora ${name} es ${lowerFirst(ruleText(plan.rule))}. ¿Cada cuánto lo quieres?`, ...COMMON.filter(([, rule]) => !sameRule(rule, plan.rule)).map(([label, rule]) => act(label, change(rule), "Cambiado desde hoy. Lo anterior no se toca.")), leave("Dejarlo igual"));
        else if (sameRule(item.frequency, plan.rule)) turn.said.push(`${name} ya está así: ${lowerFirst(ruleText(plan.rule))}.`);
        else propose(change(item.frequency), `¿Cambio la frecuencia de ${name}?`);
        break;
      }
      case "amount": if (measure) propose({ type: "habit_plan", habitId: habit.id, rule: null, measure }, `¿Cambio la cantidad de ${name}?`); else turn.undone.push(`No he entendido la cantidad para ${name}.`); break;
      case "pause": propose({ type: "habit_pause", habitId: habit.id, until: item.date && item.date > today ? item.date : null }, `¿Pongo ${name} en pausa?`); break;
      case "resume": propose({ type: "habit_resume", habitId: habit.id }, `¿Retomamos ${name}?`); break;
      case "archive": propose({ type: "habit_archive", habitId: habit.id }, `¿Archivo ${name}?`); break;
      case "remind": {
        const at = (time: string): Action => ({ type: "habit_remind", habitId: habit.id, time });
        if (item.time) propose(at(item.time), `¿Pongo un aviso para ${name}?`);
        else ask(`¿A qué hora te aviso de ${name}? Solo puedo hacerlo mientras tengas Nexto abierto.`, ...[...new Set([habit.time ?? "09:00", "14:00", "21:00"])].map((time) => act(`A las ${clock(time)}`, at(time), `Aviso puesto a las ${clock(time)}.`)));
        break;
      }
      case "smaller": {
        if (isTreatment(habit.name)) turn.undone.push("Es algo de salud, así que ahí no propongo versiones. Si algo te cuesta, coméntalo con quien te lo recetó.");
        else if (habit.versions) ask(`Con la versión mínima ya cuenta: ${lowerFirst(habit.versions.min)}.`, option("Empezar con esa", { do: "go", href: `/empezar/habito/${habit.id}?minimo` }), leave("Ahora no", "Vale. Aquí estará."));
        else propose({ type: "habit_versions", habitId: habit.id, versions: versionsFor(habit.name) }, `Puedo ponerle a ${name} tres versiones, y con cualquiera cuenta. ¿Te sirven estas?`);
      }
    }
  }
  return turn;
}

type Ask = (text: string, ...options: Option[]) => void;
type Propose = (action: Action, question: string) => void;

function create(item: HabitAsk, measure: Measure | null, taskId: string | null, context: Context, blank: (id: string) => DraftItem, turn: HabitTurn, ask: Ask, propose: Propose, known?: Habit) {
  const { snapshot, now } = context, today = dayOf(now), name = capitalize(item.name.trim());
  if (!name) return void turn.undone.push("No he entendido qué hábito quieres.");
  const twin = known ?? Object.values(snapshot.habits).find((habit) => habit.status === "active" && plain(habit.name) === plain(name));
  if (twin) {
    const plan = planAt(twin, today);
    if (item.frequency && !sameRule(item.frequency, plan.rule)) return propose({ type: "habit_plan", habitId: twin.id, rule: item.frequency, measure: null }, `«${twin.name}» ya existe. ¿Cambio su frecuencia?`);
    return void turn.said.push(`«${twin.name}» ya existe, ${lowerFirst(ruleText(plan.rule))}, así que no lo repito.`);
  }
  const make = (rule: HabitRule, from: string | null = null): Action => ({ type: "habit", name, rule, measure, taskId: from });
  const done = (rule: HabitRule) => `Creado: «${name}», ${lowerFirst(ruleText(rule))}.`;
  if (!item.frequency) return ask(`¿Cada cuánto te gustaría «${lowerFirst(name)}»?`, ...COMMON.map(([label, rule]) => act(label, make(rule), done(rule))));
  const rule = item.frequency, problem = problemWith(make(rule), snapshot, now);
  if (problem) return void turn.undone.push(problem);
  if (taskId) return ask(`«${snapshot.tasks[taskId]!.title}» ya está entre tus tareas. ¿La convierto en hábito?`, act("Convertirla en hábito", make(rule, taskId), done(rule)), act("Tener las dos cosas", make(rule), done(rule)), leave("Dejarlo como está"));
  if (item.unsure) {
    const repeat = repeatFromRule(rule), draft: DraftItem = { ...blank(context.newId()), title: name, repeat };
    return ask(`¿«${name}» es algo que quieres practicar o una tarea que se repite?`, act("Un hábito", make(rule), done(rule)), option("Una tarea que se repite", { do: "act", action: { type: "create", drafts: [draft], reviewed: true }, reply: "Guardada como tarea. Vuelve sola cada vez que la termines." }));
  }
  turn.actions.push(make(rule));
  turn.said.push(`${done(rule)}${measure ? ` ${capitalize(measureText(measure))} cada vez, y con menos también cuenta.` : ""}`);
}

function log(item: HabitAsk, habits: Habit[], taskIds: string[], routine: Routine | undefined, context: Context, blank: (id: string) => DraftItem, turn: HabitTurn, ask: Ask) {
  const { snapshot, now } = context, today = dayOf(now), day = item.date ?? today;
  const when = day === today ? "" : ` ${relativeDay(day, today)}`;
  if (day > today) return void turn.undone.push("Ese día todavía no ha llegado, así que no apunto nada.");
  const whatFor = (habit: Habit): HabitInput => {
    if (item.intent === "skip") return { do: "skip" };
    const plan = planAt(habit, day).measure;
    if (item.amount && plan) return { do: "add", amount: item.amount };
    return item.partial ? { do: "partial" } : { do: "done", ...(item.amount ? { amount: item.amount } : {}) };
  };
  const write = (habit: Habit): Action => ({ type: "habit_log", habitId: habit.id, day, what: whatFor(habit) });
  const text = (habit: Habit) => {
    const what = whatFor(habit);
    if (what.do === "skip") return `Vale, «${habit.name}» hoy no.`;
    const after = nextLog(habit, logOn(snapshot.habitLogs, habit.id, day), day, what, { now, energy: "medium" });
    if (after?.target && amountOf(after)) return `Apuntado en «${habit.name}»${when}: ${number(amountOf(after))} de ${number(after.target.target)} ${after.target.unit}${after.state === "partial" ? ". Eso cuenta" : ""}.`;
    return what.do === "partial" ? `Eso cuenta: queda apuntado en «${habit.name}»${when}.` : `¡Bien! «${habit.name}»${when}, apuntado.`;
  };
  if (!habits.length && routine) {
    const { pending } = routineDay(routine, snapshot, day);
    if (!pending.length) return void turn.said.push(`«${routine.name}» ya está${when || " por hoy"}.`);
    if (item.intent === "skip") return ask(`¿Dejo «${routine.name}» para otro día?`, option("Sí, hoy no", { do: "act_all", actions: pending.map((habit) => ({ type: "habit_log", habitId: habit.id, day, what: { do: "skip" } })), reply: "Vale, hoy no." }), leave("Dejarla como está"));
    return ask(`¿Hiciste todo lo de «${routine.name}»${when}?`, option("Sí, todo", { do: "act_all", actions: pending.map((habit) => ({ type: "habit_log", habitId: habit.id, day, what: { do: "done" } })), reply: `Apuntado: «${routine.name}» completa.` }), option("Solo una parte", { do: "go", href: `/habitos/rutina/${routine.id}` }));
  }
  if (!habits.length && !taskIds.length) {
    const draft = { ...blank(context.newId()), title: capitalize(item.name || "Algo que has hecho") };
    return ask("No lo tenía apuntado, pero cuenta igual. ¿Lo guardo como hecho?", act("Guardar como hecho", { type: "create", drafts: [draft], reviewed: true, done: true }, "Apuntado. Bien hecho."), leave("No hace falta", "Vale, me quedo con la buena noticia."));
  }
  if (habits.length + taskIds.length > 1) {
    const taskAction = (taskId: string): Action => ({ type: item.partial ? "progress" : "complete", taskId });
    const options = [...habits.map((habit) => ({ label: `El hábito «${habit.name}»`, action: write(habit) })), ...taskIds.map((id) => ({ label: `La tarea «${snapshot.tasks[id]!.title}»`, action: taskAction(id) }))].slice(0, 3);
    return ask("¿Dónde lo apunto?", ...options.map(({ label, action }) => act(label, action, "Apuntado. Bien hecho.")), ...(options.length === 2 ? [option("En los dos sitios", { do: "act_all", actions: options.map(({ action }) => action), reply: "Apuntado en los dos." })] : []));
  }
  const habit = habits[0];
  if (!habit) return void turn.actions.push({ type: item.partial ? "progress" : "complete", taskId: taskIds[0]! }), void turn.said.push(`¡Bien! «${snapshot.tasks[taskIds[0]!]!.title}», apuntado.`);
  const { measure } = planAt(habit, day);
  if (item.amount && measure && item.unit && !SAME_UNIT(item.unit, measure.unit)) return ask(`«${habit.name}» lo cuentas en ${measure.unit}. ¿Cómo lo dejo${when}?`, act("Hecho", { type: "habit_log", habitId: habit.id, day, what: { do: "enough" } }, "Hecho."), act("A medias", { type: "habit_log", habitId: habit.id, day, what: { do: "partial" } }, "Eso cuenta. Apuntado a medias."));
  const already = logOn(snapshot.habitLogs, habit.id, day);
  if (nextLog(habit, already, day, whatFor(habit), { now, energy: "medium" }) === undefined) return void turn.said.push(`«${habit.name}» ya estaba apuntado${when || " hoy"}.`);
  turn.actions.push(write(habit)); turn.said.push(text(habit));
}

function routineAsk(item: HabitAsk, routine: Routine | undefined, habits: Habit[], snapshot: Snapshot, turn: HabitTurn, ask: Ask, propose: Propose) {
  if (item.intent === "routine_create") {
    const name = capitalize(item.name.trim()) || "Rutina nueva";
    const twin = Object.values(snapshot.routines).find((one) => one.status !== "archived" && plain(one.name) === plain(name));
    if (twin) return void turn.said.push(`«${twin.name}» ya existe. La tienes en Hábitos.`);
    const make = (steps: string[]): Action => ({ type: "routine", name, part: item.part, habits: steps });
    if (item.steps.length) return propose(make(item.steps), `¿Creo la rutina «${name}»?`);
    const starters = STARTERS[item.part ?? "afternoon"];
    return ask(`Puedo crear «${name}» con tres pasos pequeños: ${new Intl.ListFormat("es-ES").format(starters.map(lowerFirst))}. ¿Te sirve?`, act("Sí, con esos", make(starters), "Creada. Puedes cambiar los pasos cuando quieras, y con hacer alguno ya cuenta."), act("Crearla vacía", make([]), "Creada, sin pasos. Añádelos en Hábitos, en Rutinas."), leave("Ahora no", "Vale, no la creo."));
  }
  if (!routine) return void turn.undone.push(`No encuentro ${item.name ? `la rutina «${item.name}»` : "esa rutina"}.`);
  const name = `«${routine.name}»`, current = routine.habitIds.map((id) => ({ id }));
  const change = (next: ({ id: string } | { name: string })[]): Action => ({ type: "routine_habits", routineId: routine.id, habits: next });
  switch (item.intent) {
    case "routine_add": {
      const fresh = [...habits.filter((habit) => !routine.habitIds.includes(habit.id)).map(({ id }) => ({ id })), ...item.steps.map((step) => ({ name: capitalize(step) }))];
      return fresh.length ? propose(change([...current, ...fresh]), `¿Lo añado a ${name}?`) : void turn.said.push(`Eso ya está en ${name}.`);
    }
    case "routine_remove": { const out = new Set(habits.map((habit) => habit.id)); return current.some(({ id }) => out.has(id)) ? propose(change(current.filter(({ id }) => !out.has(id))), `¿Lo saco de ${name}? El hábito sigue existiendo.`) : void turn.undone.push(`Eso no está en ${name}.`); }
    case "routine_order": { const first = habits.map((habit) => habit.id).filter((id) => routine.habitIds.includes(id)); if (first.length < 2) return void turn.undone.push("No he entendido el orden. En la página de la rutina puedes moverlos con botones.");
      // The ones named take, in the order said, the places they already had.
      let at = 0; return propose(change(current.map(({ id }) => ({ id: first.includes(id) ? first[at++]! : id }))), `¿Cambio el orden de ${name}?`); }
    case "routine_pause": return propose({ type: "routine_status", routineId: routine.id, status: "paused" }, `¿Pongo ${name} en pausa?`);
    case "routine_resume": return propose({ type: "routine_status", routineId: routine.id, status: "active" }, `¿Retomamos ${name}?`);
    default: return propose({ type: "routine_status", routineId: routine.id, status: "archived" }, `¿Archivo ${name}?`);
  }
}

const ABOUT_HABITS = /\bh[aá]bitos?\b|\brutinas?\b/i;
/** Only the habits and routines a message may be about. The model never sees the rest, nor any history. */
export function relatedHabits(text: string, snapshot: Snapshot, now: Date): { habits: Habit[]; routines: Routine[] } {
  const live = Object.values(snapshot.habits).filter((habit) => habit.status === "active"), all = ABOUT_HABITS.test(text);
  const routines = Object.values(snapshot.routines).filter((routine) => routine.status !== "archived" && (/\brutina/i.test(text) || sharedRoots(text, routine.name) > 0)).slice(0, 6);
  const inside = new Set(routines.flatMap((routine) => routine.habitIds));
  const today = dayOf(now);
  return { routines, habits: live.map((habit) => ({ habit, score: sharedRoots(text, habit.name) * 2 + (inside.has(habit.id) ? 1 : 0) + (all && isDue(habit, historyOf(snapshot.habitLogs, habit.id), today) ? 1 : 0) })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, 10).map(({ habit }) => habit) };
}
export function habitForModel(habit: Habit, ref: string, snapshot: Snapshot, today: string) {
  const plan = planAt(habit, today), log = logOn(snapshot.habitLogs, habit.id, today);
  return { ref, name: habit.name, frequency: ruleText(plan.rule), amount: plan.measure ? measureText(plan.measure) : null, today: pausedOn(habit, today) ? "en pausa" : log ? { done: "hecho", partial: "a medias", skipped: "hoy no" }[log.state] : "sin apuntar" };
}
