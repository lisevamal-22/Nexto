import * as z from "@/domain/zod";
import { isDay, isTime } from "@/domain/dates";
import { ANALYSIS_QUESTIONS } from "@/domain/analytics/answers";
import { PERIODS, type PeriodKey } from "@/domain/analytics/periods";
import { ruleOf } from "@/domain/habits";
import { thingItself } from "@/domain/spoken";
import { capitalize } from "@/domain/text";
import { TASK_INTENTS } from "@/domain/types";

/** What any assistant provider must return. It describes what was understood; the app decides what to do with it. */
export const ItemSchema = z.object({
  type: z.enum(["task", "project", "intention", "concern", "info"]),
  title: z.string().describe("Texto breve en español. En tareas e intenciones, solo la cosa en sí: empieza por infinitivo, sin la fecha y sin muletillas ni rodeos como 'tengo que', 'debería' o 'necesito' ('ay, pues debería llamar al banco' es 'Llamar al banco')."),
  category: z.enum(["Casa", "Trabajo", "Salud", "Gestiones", "Estudio", "Personal"]),
  priority: z.number().int().describe("2 salvo que la persona diga que es urgente o importante (3) o que da igual (1)"),
  deadline: z.string().nullable().describe("Día del que habla: yyyy-mm-dd o null"),
  date_kind: z.enum(["deadline", "plan", "appointment"]).describe("Qué significa el día. deadline: tiene que estar hecho para entonces, o no está claro. plan: es cuándo piensa hacerlo ('el jueves a las 10 me pongo con…'). appointment: ocurre a una hora fija, como una cita o una reunión"),
  deadline_explicit: z.boolean().describe("true solo si la persona dijo esa fecha para este elemento"),
  time: z.string().nullable().describe("HH:mm si dice una hora, si no null"),
  estimate_min: z.number().int().describe("Entre 1 y 480"),
  energy: z.enum(["low", "medium", "high"]),
  start_difficulty: z.number().int().describe("1 fácil de empezar, 3 cuesta mucho"),
  first_step: z.string().nullable().describe("Primera microacción concreta para tareas e intenciones"),
  first_step_min: z.number().int().describe("Entre 1 y 15"),
  project_steps: z.array(z.string()).describe("De 2 a 4 primeras tareas, solo para proyectos"),
  project: z.string().nullable().describe("Referencia (p1, p2…) solo si la persona nombra ese proyecto"),
  unclear: z.boolean().describe("true si no se entiende qué habría que hacer, como 'lo del banco'"),
  remind: z.object({ day: z.string().nullable().describe("yyyy-mm-dd"), time: z.string().nullable().describe("HH:mm") }).nullable().describe("Solo si pide que se lo recuerden o que se le avise. Cuándo quiere el aviso, que no es la fecha límite. null si no lo pide"),
  depends_on: z.number().int().nullable().describe("Posición (desde 0) de otro elemento nuevo de tipo task, solo si la persona da a entender que va antes"),
});
export const StepSchema = z.object({ title: z.string(), minutes: z.number().int(), level: z.enum(["min", "mid", "full"]).nullable() });
export const RepeatSchema = z.object({
  kind: z.enum(["weekdays", "every", "monthly"]),
  days: z.array(z.number().int()).describe("En weekdays: 0 domingo, 1 lunes… 6 sábado"),
  every: z.number().int().describe("En every: cada cuántos días"),
  monthDay: z.number().int().describe("En monthly: día del mes"),
});
export const ProjectActionSchema = z.object({
  intent: z.enum(["create", "pause", "resume", "finish", "archive"]),
  ref: z.string().nullable().describe("Referencia (p1, p2…). null en create o si no está en la lista"),
  name: z.string().describe("Nombre del proyecto"),
});
export const TaskActionSchema = z.object({
  intent: z.enum(TASK_INTENTS),
  refs: z.array(z.string()).describe("Referencias (t1, t2…) de la lista. Una si está claro, varias si puede ser más de una, ninguna si no está. En merge, las dos tareas. En depend, primero la que espera y después la que va antes."),
  said: z.string().describe("Cómo la ha nombrado la persona, empezando por infinitivo si es posible"),
  date: z.string().nullable().describe("yyyy-mm-dd, solo en change_date, plan y remind"),
  time: z.string().nullable().describe("HH:mm, solo en plan, change_date y remind"),
  project: z.string().nullable().describe("Referencia (p1, p2…), solo en assign"),
  repeat: RepeatSchema.nullable().describe("Solo en repeat. null si quiere que deje de repetirse"),
  value: z.string().nullable().describe("En tag, la etiqueta. En prioritize: high, medium o low. En remind: off si ya no quiere el aviso"),
});
export const HABIT_INTENTS = ["create", "log", "skip", "still_open", "frequency", "amount", "pause", "resume", "archive", "smaller", "remind", "idea", "which_now", "routine_create", "routine_add", "routine_remove", "routine_order", "routine_pause", "routine_resume", "routine_archive"] as const;
export const FrequencySchema = z.object({
  kind: z.enum(["weekdays", "every", "weekly", "flexible", "weeks", "months"]).describe("weekdays: días fijos de la semana, o todos. every: cada N días. weekly: N veces por semana; si además dice qué días prefiere van en on, y si es un día sí y otro no, gap es 2. flexible: aproximado, entre min y max días. weeks y months: una vez cada every semanas o meses"),
  days: z.array(z.number().int()).describe("En weekdays: 0 domingo, 1 lunes… 6 sábado"),
  every: z.number().int(), times: z.number().int(), min: z.number().int(), max: z.number().int(),
  on: z.array(z.number().int()).optional().describe("En weekly y weeks: los días que mejor le vienen, si los dice"),
  gap: z.number().int().optional().describe("En weekly: días de una vez a la siguiente, si lo dice"),
  monthDay: z.number().int().optional().describe("En months: hacia qué día del mes, si lo dice"),
});
export const HabitActionSchema = z.object({
  intent: z.enum(HABIT_INTENTS),
  refs: z.array(z.string()).describe("Referencias de la lista: h1… hábitos, r1… rutinas. En log, añade también t1… si puede ser una tarea. Vacío si no está"),
  name: z.string().describe("Nombre del hábito o la rutina, sin la frecuencia ni la cantidad. En hábitos, en infinitivo"),
  frequency: FrequencySchema.nullable().describe("Solo si la dice. Nunca la supongas"),
  amount: z.number().nullable().describe("Cantidad que dice, si dice alguna"),
  unit: z.string().nullable().describe("minutos, páginas, vasos…"),
  partial: z.boolean().describe("En log: true si solo hizo una parte y no dice cuánto"),
  date: z.string().nullable().describe("yyyy-mm-dd. En log, el día en que lo hizo si no fue hoy. En pause, el día en que vuelve"),
  time: z.string().nullable().describe("HH:mm, solo en remind"),
  part: z.enum(["morning", "afternoon", "evening"]).nullable().describe("Momento del día de una rutina"),
  steps: z.array(z.string()).describe("Pasos que nombra para una rutina y que no están en la lista"),
  unsure: z.boolean().describe("En create: true si no está claro si es algo que practica o una tarea que se repite, como fregar o pagar algo"),
});
export const APP_QUESTIONS = ["points", "how", "level", "achievements", "item", "week", ...ANALYSIS_QUESTIONS] as const;
const PERIOD_KEYS = PERIODS.map(([key]) => key).filter((key) => key !== "fechas") as [PeriodKey, ...PeriodKey[]];
/** The few settings that can be changed or found by talking. The app carries them out. */
export const APP_REQUESTS = ["theme_light", "theme_dark", "theme_system", "text_bigger", "text_smaller", "text_normal", "silence_hour", "silence_tomorrow", "silence_on", "silence_off", "open_about", "open_time", "open_assistant", "open_habits", "open_notices", "open_pet", "open_look", "open_data", "open_memory"] as const;
export const UnderstoodSchema = z.object({
  urgent_help: z.boolean().describe("true si hay ideas de autolesión o una emergencia"),
  emotion: z.enum(["none", "overwhelmed", "stuck", "ready"]),
  reply: z.string(),
  new_items: z.array(ItemSchema),
  task_actions: z.array(TaskActionSchema),
  project_actions: z.array(ProjectActionSchema),
  habit_actions: z.array(HabitActionSchema),
  asks_day: z.string().nullable().describe("yyyy-mm-dd si pregunta qué tiene ese día. La app le enseña la respuesta"),
  asks_app: z.enum(APP_QUESTIONS).nullable().describe("Solo si pregunta por sus puntos, niveles o logros, por lo que ha avanzado o por lo que muestran sus registros. La app contesta con sus datos"),
  asks_item: z.string().nullable().describe("En item, el objeto o logro que nombra. Si no, null"),
  asks_period: z.enum(PERIOD_KEYS).nullable().describe("Con asks_app, el periodo que nombra. null si no dice ninguno"),
  app_request: z.enum(APP_REQUESTS).nullable().describe("Solo si pide cambiar el tema, la letra o silenciar los avisos de la app, o pregunta dónde se cambia algo de la configuración"),
  wants_next: z.boolean().describe("true si pregunta por dónde empezar o qué hacer ahora"),
  hypothetical: z.string().nullable().describe("Idea que solo se plantea, sin intención clara de hacerla"),
  tone_request: z.enum(["supportive", "direct", "adaptive"]).nullable(),
  energy_request: z.enum(["low", "medium", "high"]).nullable().describe("Solo si dice qué energía tiene. No la deduzcas"),
  best_time: z.enum(["morning", "afternoon", "evening"]).nullable().describe("Solo si dice a qué hora del día trabaja mejor"),
});
export const SmallerSchema = z.object({ title: z.string(), minutes: z.number().int() });
/** A remark about totals the app has already written. */
export const CommentSchema = z.object({ comment: z.string() });
export const StepsSchema = z.object({ steps: z.array(StepSchema) });

export type OrganizedItem = z.infer<typeof ItemSchema>;
export type Organized = { urgent_help: boolean; reply: string; items: OrganizedItem[] };
export type Understood = z.infer<typeof UnderstoodSchema> & {
  /** Only the local parser fills these; a model says it in its reply. */
  local?: { question: "memory" | "unknown" | null };
};

export const MAX_TEXT = 6000;
const Title = z.string().min(1).max(300);
export const RequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("converse"), text: z.string().trim().min(1).max(MAX_TEXT), tone: z.enum(["supportive", "direct", "adaptive"]), energy: z.enum(["low", "medium", "high"]),
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), turns: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(MAX_TEXT) })).max(6),
    tasks: z.array(z.object({ ref: z.string().regex(/^t\d+$/), title: Title, deadline: z.string().nullable(), time: z.string().nullable(), started: z.boolean() })).max(12),
    projects: z.array(z.object({ ref: z.string().regex(/^p\d+$/), name: Title })).max(8),
    habits: z.array(z.object({ ref: z.string().regex(/^h\d+$/), name: Title, frequency: z.string().max(120), amount: z.string().max(60).nullable(), today: z.string().max(20) })).max(12).default([]),
    routines: z.array(z.object({ ref: z.string().regex(/^r\d+$/), name: Title, steps: z.array(Title).max(30) })).max(8).default([]),
    preferences: z.array(z.string().max(200)).max(10),
  }),
  z.object({ action: z.literal("smaller"), task: Title, step: Title, minutes: z.number().positive() }),
  z.object({ action: z.literal("decompose"), task: Title }),
  z.object({ action: z.literal("comment"), question: z.enum(ANALYSIS_QUESTIONS), period: z.string().max(80), figures: z.array(z.object({ name: z.string().max(80), value: z.number().finite() })).min(1).max(12) }),
]);
export type AssistantRequest = z.infer<typeof RequestSchema>;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

/** The schema guarantees the shape; this guarantees sensible values. */
export function normalize(result: Organized): Organized {
  const kept = result.items.map((item, index) => ({ item, index })).filter(({ item }) => item.title.trim());
  const position = new Map(kept.map(({ index }, at) => [index, at]));
  return {
    ...result,
    reply: result.reply.trim(),
    items: kept.map(({ item, index }) => {
      const target = item.depends_on === null || item.depends_on === index ? undefined : position.get(item.depends_on);
      return {
        ...item,
        title: (item.type === "task" ? capitalize(thingItself(item.title)) : item.title.trim()).slice(0, 200),
        priority: clamp(item.priority, 1, 3),
        // An appointment without a day and a time is just a date.
        date_kind: item.date_kind === "appointment" && !(isDay(item.deadline) && isTime(item.time)) ? "plan" as const : item.date_kind,
        start_difficulty: clamp(item.start_difficulty, 1, 3),
        estimate_min: clamp(item.estimate_min, 1, 480),
        first_step_min: clamp(item.first_step_min, 1, 15),
        deadline: isDay(item.deadline) ? item.deadline : null,
        time: isDay(item.deadline) && isTime(item.time) ? item.time : null,
        remind: item.type === "task" && item.remind ? { day: isDay(item.remind.day) ? item.remind.day : null, time: isTime(item.remind.time) ? item.remind.time : null } : null,
        depends_on: item.type === "task" && target !== undefined && result.items[item.depends_on!]?.type === "task" ? target : null,
      };
    }),
  };
}
function cleanRule({ kind, days, every, times, min, max, on = [], gap, monthDay }: z.infer<typeof FrequencySchema>) {
  const usual = [...new Set(on.filter((day) => day >= 0 && day <= 6))];
  const from = clamp(min, 1, 365);
  return ruleOf({ kind, ...(kind === "weekdays" ? { days: [...new Set(days.filter((day) => day >= 0 && day <= 6))] } : {}), ...(kind === "every" || kind === "weeks" || kind === "months" ? { every: clamp(every, 1, kind === "every" ? 365 : 60) } : {}), ...(kind === "months" && monthDay ? { monthDay: clamp(monthDay, 1, 31) } : {}), ...(kind === "weeks" && usual.length ? { on: usual.slice(0, 1) } : {}), ...(kind === "weekly" && usual.length ? { on: usual } : {}), ...(kind === "weekly" && gap && gap > 1 ? { gap: clamp(gap, 2, 6) } : {}), ...(kind === "weekly" ? { times: clamp(times, 1, 7) } : {}), ...(kind === "flexible" ? { min: from, max: Math.max(from, clamp(max, 1, 365)) } : {}) });
}
export function normalizeUnderstood(raw: Understood, refs: ReadonlySet<string>): Understood {
  const known = (ref: string | null) => (ref && refs.has(ref) ? ref : null);
  const { items } = normalize({ urgent_help: false, reply: "", items: raw.new_items.slice(0, 30) });
  return {
    ...raw, reply: raw.reply.trim().slice(0, 600), new_items: items.map((item) => ({ ...item, project: known(item.project) })), asks_day: isDay(raw.asks_day) ? raw.asks_day : null, asks_item: raw.asks_item?.trim().slice(0, 80) || null,
    project_actions: raw.project_actions.slice(0, 5).map((action) => ({ ...action, ref: known(action.ref), name: action.name.trim().slice(0, 120) })), hypothetical: raw.hypothetical?.trim() || null,
    habit_actions: raw.habit_actions.slice(0, 10).map((action) => ({
      ...action, name: action.name.trim().slice(0, 120), refs: [...new Set(action.refs)].filter((ref) => refs.has(ref)), date: isDay(action.date) ? action.date : null, time: isTime(action.time) ? action.time : null,
      amount: action.amount && action.amount > 0 && action.amount <= 100_000 ? action.amount : null, unit: action.unit?.trim().slice(0, 20) || null, steps: action.steps.map((step) => step.trim().slice(0, 120)).filter(Boolean).slice(0, 12),
      frequency: action.frequency && cleanRule(action.frequency),
    })),
    task_actions: raw.task_actions.slice(0, 10).map((action) => ({ ...action, said: action.said.trim().slice(0, 200), refs: [...new Set(action.refs)].filter((ref) => refs.has(ref)), date: isDay(action.date) ? action.date : null, time: isTime(action.time) ? action.time : null, project: known(action.project), value: action.value?.trim().slice(0, 40) || null,
      repeat: action.repeat && { kind: action.repeat.kind, days: [...new Set(action.repeat.days.filter((day) => day >= 0 && day <= 6))], every: clamp(action.repeat.every, 1, 365), monthDay: clamp(action.repeat.monthDay, 1, 31) } })),
  };
}
export function normalizeSteps(steps: z.infer<typeof StepSchema>[]) {
  return steps.filter((step) => step.title.trim()).slice(0, 6).map((step) => ({ title: step.title.trim().slice(0, 200), minutes: clamp(step.minutes, 1, 240), level: step.level }));
}
