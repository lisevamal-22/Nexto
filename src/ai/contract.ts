import { z } from "zod";

/** What any assistant provider must return. The app validates it and applies the changes itself. */
export const ItemSchema = z.object({
  type: z.enum(["task", "project", "intention", "concern", "info"]),
  title: z.string().describe("Texto breve en español. En tareas, empieza por infinitivo y no incluye la fecha."),
  category: z.enum(["Casa", "Trabajo", "Salud", "Gestiones", "Estudio", "Personal"]),
  priority: z.number().int().describe("1 baja, 2 normal, 3 alta"),
  deadline: z.string().nullable().describe("yyyy-mm-dd o null"),
  deadline_explicit: z.boolean().describe("true solo si la persona dijo la fecha"),
  time: z.string().nullable().describe("HH:mm solo si es una cita con hora, si no null"),
  estimate_min: z.number().int().describe("Entre 1 y 480"),
  energy: z.enum(["low", "medium", "high"]),
  start_difficulty: z.number().int().describe("1 fácil de empezar, 3 cuesta mucho"),
  first_step: z.string().nullable().describe("Primera microacción concreta para tareas e intenciones"),
  first_step_min: z.number().int().describe("Entre 1 y 15"),
  project_steps: z.array(z.string()).describe("De 2 a 4 primeras tareas, solo para proyectos"),
  depends_on: z.number().int().nullable().describe("Posición (desde 0) de otro elemento de tipo task, si parece depender de él"),
});
export const OrganizeSchema = z.object({
  urgent_help: z.boolean().describe("true si hay ideas de autolesión o una emergencia"),
  reply: z.string(),
  items: z.array(ItemSchema),
});
export const SmallerSchema = z.object({ title: z.string(), minutes: z.number().int() });

export type OrganizedItem = z.infer<typeof ItemSchema>;
export type Organized = z.infer<typeof OrganizeSchema>;

export const MAX_TEXT = 6000;
export const RequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("organize"), text: z.string().trim().min(1).max(MAX_TEXT), tone: z.enum(["supportive", "direct", "adaptive"]), energy: z.enum(["low", "medium", "high"]), today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("smaller"), task: z.string().min(1).max(300), step: z.string().min(1).max(300), minutes: z.number().positive() }),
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
