import { hoursOn, isWorkDay, preferencesOf } from "../preferences";
import { entriesBetween, loadOf, weekDays } from "../calendar";
import { addDays, longDay, shortDay } from "../dates";
import type { Snapshot } from "../types";
import { habitViews, routineViews } from "./habits";
import { insightsOf } from "./insights";
import { compare, figuresIn, METRICS, summary, worldOf, type World } from "./metrics";
import { DEFAULT_PERIOD, periodOf, spanText, type PeriodKey } from "./periods";
import { measured, MIN_MEASURED, precisionOf, projectsView, putOff, ratioText } from "./tasks";
import { byPart, MIN_TIMED } from "./time";
import { join, plural } from "./words";

export const ANALYSIS_QUESTIONS = ["progress", "habits_kept", "postponed", "best_time", "estimates", "quiet_projects", "routines_change", "learn", "next_week"] as const;
export type AnalysisQuestion = (typeof ANALYSIS_QUESTIONS)[number];
export const isAnalysis = (value: string): value is AnalysisQuestion => (ANALYSIS_QUESTIONS as readonly string[]).includes(value);

export interface Answer { text: string; href: string; label: string; /** What the model may see if the user lets it: totals, never names. */ figures: { name: string; value: number }[]; period: string; next: boolean }
/** Without a period, the one that has enough behind it to answer that. */
const USUAL: Record<AnalysisQuestion, PeriodKey> = { progress: DEFAULT_PERIOD, habits_kept: DEFAULT_PERIOD, postponed: "3-meses", best_time: "3-meses", estimates: "6-meses", quiet_projects: "6-meses", routines_change: "3-meses", learn: "3-meses", next_week: "3-meses" };
const VIEW: Record<AnalysisQuestion, string> = { progress: "resumen", habits_kept: "habitos", postponed: "tareas", best_time: "tiempo", estimates: "tareas", quiet_projects: "tareas", routines_change: "habitos", learn: "observaciones", next_week: "observaciones" };
export const viewHref = (view: string, period: string) => `/analisis?vista=${view}&periodo=${period}`;

/** Written from the records. The same functions that draw the screen, so both always say the same. */
export function answer(question: AnalysisQuestion, asked: PeriodKey | null, snapshot: Snapshot, today: string): Answer {
  const key = asked && asked !== "fechas" ? asked : USUAL[question], world = worldOf(snapshot, periodOf(key, today), today);
  const { text, figures = [], next = false } = SAY[question](world);
  return { text, figures, next, period: spanText(world.period, today), href: viewHref(VIEW[question], key), label: "Ver los datos" };
}

type Said = { text: string; figures?: Answer["figures"]; next?: boolean };
const span = ({ period, today }: World) => spanText(period, today);
/** The days of next week with more room, from what is really in the calendar. */
function spaceText({ snapshot, today }: World): string {
  const preferences = preferencesOf(snapshot), days = weekDays(addDays(today, 7)), entries = entriesBetween(snapshot, days[0]!, days[6]!, today);
  const free = days.filter((day) => ["free", "light"].includes(loadOf(entries.filter((entry) => entry.day === day), hoursOn(preferences, day).start, hoursOn(preferences, day).end, preferences.dayLoad)))
    // Working days first: that is where most things have to fit.
    .sort((a, b) => Number(isWorkDay(preferences, b)) - Number(isWorkDay(preferences, a)) || a.localeCompare(b));
  return free.length === 7 ? "La semana que viene tienes sitio todos los días." : free.length ? `La semana que viene hay más sitio ${free.length > 3 ? `en ${free.length} días, empezando por` : ""} ${join(free.slice(0, 3).map((day) => `el ${longDay(day)}`))}.`.replace("  ", " ") : "La semana que viene ya está bastante llena.";
}
const SAY: Record<AnalysisQuestion, (world: World) => Said> = {
  progress(world) {
    const figures = figuresIn(world.snapshot, world.list), against = compare(world);
    const pairs = typeof against === "string" || !world.list.length ? "" : ` En los mismos días de antes (${spanText(world.previous!, world.today)}): ${join(against.rows.map(([name, , then]) => `${then} ${name.toLowerCase()}`))}.`;
    return { text: `${summary(world)} Cuento ${span(world)}.${pairs}`, next: !world.list.length, figures: [["tareas terminadas", figures.tasks.value], ["pasos dados", figures.steps.value], ["veces con hábitos", figures.habits.value], ["proyectos con avances", figures.projects.value]].map(([name, value]) => ({ name: name as string, value: value as number })) };
  },
  habits_kept(world) {
    const views = habitViews(world).filter((view) => !view.treatment && view.done > 0);
    if (!views.length) return { text: `No tengo hábitos hechos ${span(world)}. Cuando apuntes alguno, te lo podré decir.` };
    const close = views.flatMap((view) => (view.perWeek ? [{ view, off: Math.abs(view.perWeek.real - view.perWeek.target) / view.perWeek.target }] : [])).sort((a, b) => a.off - b.off).slice(0, 3).filter(({ off }) => off <= 0.34);
    const most = [...views].sort((a, b) => b.done - a.done).slice(0, 3);
    return { text: close.length ? `Los que van más cerca de la frecuencia que elegiste, ${span(world)}: ${join(close.map(({ view }) => `«${view.habit.name}» (${view.done} ${view.done === 1 ? "vez" : "veces"})`))}. No dice nada malo de los demás.` : `Los que más has hecho, ${span(world)}: ${join(most.map((view) => `«${view.habit.name}» (${view.done})`))}. Aún no hay semanas enteras suficientes para compararlos con lo que elegiste.`, figures: most.map((view, index) => ({ name: `hábito ${index + 1}, veces`, value: view.done })) };
  },
  postponed(world) {
    const all = putOff(world, world.period), list = all.filter((put) => put.postponed > 0 && put.open >= 5).sort((a, b) => b.postponed / b.open - a.postponed / a.open);
    if (!all.some((put) => put.postponed)) return { text: `No has dejado nada para luego con «Ahora no» ${span(world)}, o no consta. Cambiar una fecha límite no lo apunto como aplazar.` };
    if (!list.length) return { text: `Has dejado para luego ${plural(all.reduce((sum, put) => sum + put.postponed, 0), "tarea", "tareas")} ${span(world)}. Son pocas para hablar de un tipo concreto.` };
    const [top] = list;
    return { text: `Con «Ahora no», lo que más dejas para luego es lo de ${top!.category}: ${top!.postponed} de ${top!.open} tareas, ${span(world)}. A veces basta con un primer paso más pequeño.`, figures: list.flatMap((put) => [{ name: `${put.category}: dejadas para luego`, value: put.postponed }, { name: `${put.category}: abiertas`, value: put.open }]) };
  },
  best_time(world) {
    const parts = byPart(world.list), total = parts.reduce((sum, part) => sum + part.value, 0);
    if (total < MIN_TIMED) return { text: `Todavía no puedo decirlo: ${span(world)} tengo ${plural(total, "avance", "avances")} con hora, y con menos de ${MIN_TIMED} sería adivinar.` };
    const [top] = [...parts].sort((a, b) => b.value - a.value), seen = insightsOf(world.snapshot, world.today).some((item) => item.key === "daypart");
    return { text: `${span(world).replace(/^./, (letter) => letter.toUpperCase())}, lo que más marcas es ${{ morning: "por la mañana", afternoon: "por la tarde", evening: "por la noche", night: "de madrugada" }[top!.key]}: ${top!.value} de ${total} avances. ${seen ? "Se repite semana tras semana." : "De momento es solo un recuento, no una regla."}`, figures: parts.map((part) => ({ name: part.name, value: part.value })) };
  },
  estimates(world) {
    const { list, finished } = measured(world, world.period), known = list.filter((item) => item.by !== "unknown"), own = known.filter((item) => item.by === "user"), use = own.length >= MIN_MEASURED ? own : known.filter((item) => item.by === "assistant");
    if (use.length < MIN_MEASURED) return list.length >= MIN_MEASURED && !known.length ? { text: `Tengo ${list.length} tareas medidas ${span(world)}: duraron ${ratioText(precisionOf("", list).ratio)}. Pero no guardaba quién puso esas estimaciones, así que no sé si son tuyas.` } : { text: `Aún no lo sé: ${span(world)} hay ${plural(use.length, "tarea medida", "tareas medidas")} y hacen falta ${MIN_MEASURED}. Se miden solas con el temporizador de «Empezar».` };
    const { ratio, estimate, actual } = precisionOf("", use), mine = use === own;
    return { text: `Tus tareas medidas duran ${ratioText(ratio)}: lo habitual son ${Math.round(actual)} minutos, con ${Math.round(estimate)} previstos. Son ${use.length} de ${finished} terminadas, ${span(world)}. ${mine ? "Las estimaciones eran tuyas." : "Esas estimaciones las puse yo, no tú."}`, figures: [{ name: "minutos previstos", value: Math.round(estimate) }, { name: "minutos reales", value: Math.round(actual) }, { name: "tareas medidas", value: use.length }] };
  },
  quiet_projects(world) {
    const list = projectsView(world, "mes").filter((view) => view.project.status === "active" && view.pending > 0).sort((a, b) => (a.last ?? a.created).localeCompare(b.last ?? b.created)).slice(0, 3);
    return list.length ? { text: `Por último movimiento: ${join(list.map((view) => `«${view.project.name}» (${view.last ? shortDay(view.last) : "aún sin empezar"})`))}. Si alguno ahora no toca, puedes ponerlo en pausa.` } : { text: "No tienes proyectos activos con cosas pendientes." };
  },
  routines_change(world) {
    const { period, snapshot } = world, half = Math.floor(period.days / 2), older = { from: period.from, to: addDays(period.from, half - 1) }, recent = { from: addDays(period.to, -half + 1), to: period.to };
    const then = routineViews({ snapshot, period: older }), now = routineViews({ snapshot, period: recent });
    const said = now.flatMap((view) => { const old = then.find((other) => other.routine.id === view.routine.id); return !old || old.days.length < 4 || view.days.length < 4 ? [] : [`«${view.routine.name}»: lo habitual era hacer ${old.done} de ${old.total} pasos y ahora son ${view.done} de ${view.total} (${old.days.length} días antes, ${view.days.length} después)`]; });
    return said.length ? { text: `Comparo las dos mitades, ${span(world)}. ${said.join(". ")}.` } : { text: now.length ? `Has hecho ${join(now.map((view) => `«${view.routine.name}» ${plural(view.days.length, "día", "días")}`))}, ${spanText(recent, world.today)}. Falta historia anterior para ver qué ha cambiado.` : `No hay rutinas empezadas ${span(world)}.` };
  },
  learn(world) {
    const [one, two] = insightsOf(world.snapshot, world.today);
    if (one) return { text: [one, two].flatMap((item) => (item ? [`${item.title}: ${item.facts.map((fact) => fact.charAt(0).toLowerCase() + fact.slice(1)).join("; ")}.`] : [])).join(" ") + " Son observaciones, no reglas." };
    return { text: world.list.length ? `${summary(world)} Todavía no veo un patrón que se repita. Hacen falta al menos dos semanas y diez avances, y a veces simplemente no lo hay.` : "Todavía no hay datos suficientes. Con dos semanas y diez avances empezaré a ver si algo se repite." };
  },
  next_week(world) {
    const seen = insightsOf(world.snapshot, world.today).slice(0, 2), room = spaceText(world);
    return { text: `${seen.length ? `De tus datos: ${seen.map((item) => item.title.charAt(0).toLowerCase() + item.title.slice(1)).join("; ")}. ` : "Aún no hay un patrón claro en tus datos, así que voy a lo que hay en el calendario. "}${room}`, next: true };
  },
};
/** The definitions behind an answer, for those who want to check it. */
export const definitionOf = (question: AnalysisQuestion) => METRICS[({ progress: "tasks", habits_kept: "frequency", postponed: "postponed", best_time: "moments", estimates: "estimates", quiet_projects: "project", routines_change: "routines", learn: "days", next_week: "days" } as const)[question]];

/** What a model adds is only kept if every figure in it was given to it, and it does not judge or explain why. */
export function safeComment(comment: string, figures: Answer["figures"]): string | null {
  const text = comment.replace(/\s+/g, " ").trim(), given = new Set(figures.map(({ value }) => String(value)));
  if (!text || text.length > 320 || (text.match(/[.!?]+(\s|$)/g) ?? []).length > 2) return null;
  if ((text.match(/\d+(?:[.,]\d+)*/g) ?? []).some((said) => !given.has(said.replace(/\.(?=\d{3}\b)/g, "")))) return null;
  if (/%|por ciento|\b(cero|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veint\w*|treint\w*|cuarent\w*|cincuent\w*|sesent\w*|setent\w*|ochent\w*|novent\w*|cien\w*|mil(es)?|doble|triple|mitad|tercio|cuarto)\b/i.test(text)) return null;
  if (JUDGES.test(text)) return null;
  return text;
}
/** Words that judge, diagnose or give causes. No text of the analysis may contain them. */
export const JUDGES = /\b(perezos\w*|vag[oa]s?|vaguería|indisciplinad\w*|disciplina|inconstan\w*|irresponsab\w*|fracas\w*|fall(o|os|aste|ado|as)|culpa\w*|deberías|tendrías que|incumpl\w*|procrastin\w*|tdah|depres\w*|ansiedad|trastorno|síntoma\w*|diagn[oó]stic\w*|porque eres|eres una persona|días sin|racha\w*|mal rendimiento|productividad|productiv[oa]s?|peor(es)?|decepcion\w*|abandon\w*|retras\w*|atrasad\w*)\b/i;
