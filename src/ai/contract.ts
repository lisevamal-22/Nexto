import { z } from "zod";
import { TASK_INTENTS } from "@/domain/types";

/** What any assistant provider must return. It describes what was understood; the app decides what to do with it. */
export const ItemSchema = z.object({
  type: z.enum(["task", "project", "intention", "concern", "info"]),
  title: z.string().describe("Texto breve en español. En tareas, empieza por infinitivo y no incluye la fecha."),
  category: z.enum(["Casa", "Trabajo", "Salud", "Gestiones", "Estudio", "Personal"]),
  priority: z.number().int().describe("2 salvo que la persona diga que es urgente o importante (3) o que da igual (1)"),
  deadline: z.string().nullable().describe("yyyy-mm-dd o null"),
  deadline_explicit: z.boolean().describe("true solo si la persona dijo esa fecha para este elemento"),
  time: z.string().nullable().describe("HH:mm solo si es una cita con hora, si no null"),
  estimate_min: z.number().int().describe("Entre 1 y 480"),
  energy: z.enum(["low", "medium", "high"]),
  start_difficulty: z.number().int().describe("1 fácil de empezar, 3 cuesta mucho"),
  first_step: z.string().nullable().describe("Primera microacción concreta para tareas e intenciones"),
  first_step_min: z.number().int().describe("Entre 1 y 15"),
  project_steps: z.array(z.string()).describe("De 2 a 4 primeras tareas, solo para proyectos"),
  depends_on: z.number().int().nullable().describe("Posición (desde 0) de otro elemento nuevo de tipo task, solo si la persona da a entender que va antes"),
});
export const StepSchema = z.object({ title: z.string(), minutes: z.number().int(), level: z.enum(["min", "mid", "full"]).nullable() });
export const TaskActionSchema = z.object({
  intent: z.enum(TASK_INTENTS),
  refs: z.array(z.string()).describe("Referencias (t1, t2…) de la lista. Una si está claro, varias si puede ser más de una, ninguna si no está. En merge, las dos tareas. En depend, primero la que espera y después la que va antes."),
  said: z.string().describe("Cómo la ha nombrado la persona, empezando por infinitivo si es posible"),
  date: z.string().nullable().describe("yyyy-mm-dd, solo en change_date"),
});
export const UnderstoodSchema = z.object({
  urgent_help: z.boolean().describe("true si hay ideas de autolesión o una emergencia"),
  emotion: z.enum(["none", "overwhelmed", "stuck", "ready"]),
  reply: z.string(),
  new_items: z.array(ItemSchema),
  task_actions: z.array(TaskActionSchema),
  wants_next: z.boolean().describe("true si pregunta por dónde empezar o qué hacer ahora"),
  hypothetical: z.string().nullable().describe("Idea que solo se plantea, sin intención clara de hacerla"),
  tone_request: z.enum(["supportive", "direct", "adaptive"]).nullable(),
  energy_request: z.enum(["low", "medium", "high"]).nullable().describe("Solo si dice qué energía tiene. No la deduzcas"),
  best_time: z.enum(["morning", "afternoon", "evening"]).nullable().describe("Solo si dice a qué hora del día trabaja mejor"),
});
export const SmallerSchema = z.object({ title: z.string(), minutes: z.number().int() });
export const StepsSchema = z.object({ steps: z.array(StepSchema) });

export type OrganizedItem = z.infer<typeof ItemSchema>;
export type Organized = { urgent_help: boolean; reply: string; items: OrganizedItem[] };
export type Understood = z.infer<typeof UnderstoodSchema> & {
  /** Only the local parser fills these; a model says it in its reply. */
  local?: { reminder: boolean; question: "today" | "memory" | "unknown" | null };
};

export const MAX_TEXT = 6000;
const Title = z.string().min(1).max(300);
export const RequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("converse"), text: z.string().trim().min(1).max(MAX_TEXT), tone: z.enum(["supportive", "direct", "adaptive"]), energy: z.enum(["low", "medium", "high"]),
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), turns: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(MAX_TEXT) })).max(6),
    tasks: z.array(z.object({ ref: z.string().regex(/^t\d+$/), title: Title, deadline: z.string().nullable(), time: z.string().nullable(), started: z.boolean() })).max(12),
    preferences: z.array(z.string().max(200)).max(10),
  }),
  z.object({ action: z.literal("smaller"), task: Title, step: Title, minutes: z.number().positive() }),
  z.object({ action: z.literal("decompose"), task: Title }),
]);
export type AssistantRequest = z.infer<typeof RequestSchema>;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));
const isDay = (value: string | null) => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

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
        title: item.title.trim().slice(0, 200),
        priority: clamp(item.priority, 1, 3),
        start_difficulty: clamp(item.start_difficulty, 1, 3),
        estimate_min: clamp(item.estimate_min, 1, 480),
        first_step_min: clamp(item.first_step_min, 1, 15),
        deadline: isDay(item.deadline) ? item.deadline : null,
        time: item.time && isDay(item.deadline) && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) ? item.time : null,
        depends_on: item.type === "task" && target !== undefined && result.items[item.depends_on!]?.type === "task" ? target : null,
      };
    }),
  };
}
export function normalizeUnderstood(raw: Understood, refs: ReadonlySet<string>): Understood {
  const { items } = normalize({ urgent_help: false, reply: "", items: raw.new_items.slice(0, 30) });
  return {
    ...raw, reply: raw.reply.trim().slice(0, 600), new_items: items, hypothetical: raw.hypothetical?.trim() || null,
    task_actions: raw.task_actions.slice(0, 10).map((action) => ({ ...action, said: action.said.trim().slice(0, 200), refs: [...new Set(action.refs)].filter((ref) => refs.has(ref)), date: isDay(action.date) ? action.date : null })),
  };
}
export function normalizeSteps(steps: z.infer<typeof StepSchema>[]) {
  return steps.filter((step) => step.title.trim()).slice(0, 6).map((step) => ({ title: step.title.trim().slice(0, 200), minutes: clamp(step.minutes, 1, 240), level: step.level }));
}
