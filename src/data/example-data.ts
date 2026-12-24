import { addDays, dayOf, instantAt } from "@/domain/dates";
import { logId, ruleOf, windowFor } from "@/domain/habits";
import { estimate, guessCategory } from "@/domain/steps";
import { emptySnapshot, type ActivityEvent, type Habit, type HabitLog, type Note, type Project, type ScheduledBlock, type Snapshot, type Task } from "@/domain/types";

/** A believable week. Everything is flagged `example` and can be deleted in one action. */
export function exampleData(now: Date): Snapshot {
  const today = dayOf(now);
  const created = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const base = (id: string, days: number) => ({ id: `ejemplo-${id}`, rev: "", createdAt: created(days), example: true });
  const task = (id: string, title: string, days: number, over: Partial<Task> = {}): Task => {
    const guess = estimate(title);
    return {
      ...base(id, days), title, description: "", category: guessCategory(title), projectId: null, tags: [], notes: "", priority: null, prioritySource: over.priority ? "user" : null, deadline: null, deadlineConfirmed: false, appointment: false,
      estimateMin: guess.minutes, actualMin: null, energy: guess.energy, startDifficulty: guess.difficulty, status: "todo", postponedUntil: null,
      microactions: [{ id: `ejemplo-${id}-1`, title: guess.first.title, minutes: guess.first.minutes, doneAt: null, auto: true }], dependsOn: [], repeat: null, completedAt: null, ...over,
    };
  };
  const micro = (id: string, title: string, minutes: number, doneAt: string | null = null) => ({ id: `ejemplo-${id}`, title, minutes, doneAt });
  const hourAgo = new Date(now.getTime() - 3_600_000).toISOString();
  const tasks = [
    task("presentacion", "Preparar la presentación de resultados", 5, { category: "Trabajo", projectId: "ejemplo-trimestre", status: "doing", priority: 3, deadline: addDays(today, 2), deadlineConfirmed: true, estimateMin: 90,
      microactions: [micro("p1", "Reunir los datos en una carpeta", 10, created(1)), micro("p2", "Escribe los tres puntos que no pueden faltar", 10), micro("p3", "Haz la primera diapositiva, fea está bien", 15)] }),
    task("itv", "Llamar al taller por la ITV", 9, { category: "Gestiones", deadline: addDays(today, -2), deadlineConfirmed: true }),
    task("lavadora", "Poner una lavadora", 2, { priority: 1 }),
    task("compra", "Comprar café y detergente", 1),
    task("ingles", "Estudiar inglés", 6, { priority: 1, microactions: [micro("i1", "Abre la app de inglés", 1), micro("i2", "Aprende cinco palabras", 5), micro("i3", "Haz una lección completa", 15)] }),
    task("tarjeta", "Renovar la tarjeta sanitaria", 12, { category: "Gestiones" }),
    task("marta", "Responder a Marta sobre la cena", 1, { deadline: addDays(today, 1), deadlineConfirmed: true, energy: "low", category: "Personal", estimateMin: 5 }),
    task("caminar", "Salir a caminar un rato", 3, { priority: 1 }),
    task("equipo", "Reunión con el equipo", 4, { category: "Trabajo", appointment: true, estimateMin: 45, microactions: [] }),
    task("fisio", "Fisioterapeuta", 8, { category: "Salud", appointment: true, estimateMin: 60, microactions: [] }),
    task("plantas", "Regar las plantas", 1, { category: "Casa", status: "done", completedAt: hourAgo, microactions: [] }),
    task("numeros", "Enviar los números a contabilidad", 6, { category: "Trabajo", projectId: "ejemplo-trimestre", status: "done", completedAt: created(1), estimateMin: 30, microactions: [] }),
    task("maletas", "Comparar dos trenes a Valencia", 3, { category: "Personal", projectId: "ejemplo-viaje", tags: ["viaje"], estimateMin: 20, microactions: [micro("v1", "Mira los horarios del viernes por la tarde", 5)] }),
    task("hotel", "Reservar el alojamiento", 3, { category: "Personal", projectId: "ejemplo-viaje", tags: ["viaje"], estimateMin: 30, dependsOn: [{ taskId: "ejemplo-maletas", confirmed: true }], microactions: [micro("v2", "Guarda dos opciones que te gusten", 10)] }),
    task("basura", "Sacar el reciclaje", 4, { category: "Casa", repeat: { kind: "every", days: [], every: 3, monthDay: 1 }, energy: "low", startDifficulty: 1, estimateMin: 10 }),
    task("gimnasio", "Lo de la cuota del gimnasio", 1, { status: "inbox" }),
  ];
  const block = (id: string, taskId: string, day: string, start: string | null, minutes: number): ScheduledBlock => ({ ...base(`b-${id}`, 1), taskId: `ejemplo-${taskId}`, day, start, minutes });
  const blocks = [block("equipo", "equipo", today, "10:00", 45), block("fisio", "fisio", today, "17:30", 60), block("ingles", "ingles", addDays(today, 1), "19:00", 30), block("basura", "basura", addDays(today, 1), null, 10), block("caminar", "caminar", today, null, 30)];
  const project = (id: string, name: string, days: number, over: Partial<Project>): Project => ({ ...base(id, days), name, description: "", category: null, shape: "circle", tone: "blue", startDate: null, targetDate: null, status: "active", statusBefore: null, notes: "", completedAt: null, firstSteps: [], ...over });
  const notes: Note[] = [
    { ...base("piscina", 4), kind: "intention", text: "Me gustaría volver a la piscina", firstStep: "Mira qué día de esta semana tienes 20 minutos libres" },
    { ...base("justo", 2), kind: "concern", text: "Me preocupa ir con el tiempo justo en el trabajo", firstStep: null },
    { ...base("portal", 7), kind: "info", text: "El paquete se recoge en la papelería de la esquina", firstStep: null },
  ];
  const events: ActivityEvent[] = [
    { ...base("e1", 1), type: "micro_done", taskId: "ejemplo-presentacion", category: "Trabajo", energy: "medium", minutes: null },
    { ...base("e2", 0), createdAt: hourAgo, type: "task_done", taskId: "ejemplo-plantas", category: "Casa", energy: "medium", minutes: null },
  ];
  const habit = (id: string, name: string, rule: Habit["plans"][number]["rule"], over: Partial<Habit> = {}): Habit => ({ ...base(`h-${id}`, 40), name, description: "", notes: "", category: "Personal", shape: "circle", tone: "blue", effort: "low", time: null, startDay: addDays(today, -40), plans: [{ from: addDays(today, -40), rule, measure: null }], versions: null, pauses: [], reminder: null, status: "active", ...over });
  const habits = [
    habit("leer", "Leer", ruleOf({ kind: "weekly", times: 3 }), { shape: "arch", tone: "ink", time: "21:30", versions: { min: "Lee una página", mid: "Lee diez minutos", full: "Lee un capítulo" } }),
    habit("agua", "Beber agua", ruleOf({ kind: "weekdays" }), { category: "Salud", tone: "blue", plans: [{ from: addDays(today, -40), rule: ruleOf({ kind: "weekdays" }), measure: { target: 6, unit: "vasos" } }] }),
    habit("pelo", "Lavarme el pelo", windowFor(4), { shape: "diamond", tone: "cream" }),
    habit("dientes", "Hilo dental", ruleOf({ kind: "weekdays" }), { category: "Salud", shape: "square", tone: "sage" }),
    habit("ropa", "Dejar la ropa preparada", ruleOf({ kind: "weekdays" }), { category: "Casa", shape: "triangle", tone: "cream" }),
  ];
  const past = (id: string, hour: number, days: number[], amount: number | null = null, level: "min" | "full" | null = null): HabitLog[] => days.map((back) => {
    const day = addDays(today, -back), at = instantAt(day, hour), target = habits.find((item) => item.id === `ejemplo-h-${id}`)!.plans[0]!.measure;
    return { id: logId(`ejemplo-h-${id}`, day), rev: "", createdAt: at, example: true, habitId: `ejemplo-h-${id}`, day, state: target && (amount ?? 0) < target.target ? "partial" : "done", entries: [{ at, amount, level, energy: "medium" }], target };
  });
  const habitLogs = [...past("leer", 22, [2, 9, 13, 17, 24, 31], null, "min"), ...past("leer", 22, [5, 11, 20, 27, 34], null, "full"), ...past("agua", 20, [1, 3, 4, 8, 12, 15, 22], 6), ...past("agua", 18, [2, 6, 10, 19], 4), ...past("pelo", 9, [3, 7, 12, 16, 21, 25, 30]), ...past("dientes", 23, [1, 2, 5, 8, 9, 14, 18]), ...past("ropa", 23, [2, 5, 9, 16])];
  const night = { ...base("r-noche", 40), name: "Antes de dormir", part: "evening" as const, time: null, days: [0, 1, 2, 3, 4, 5, 6], habitIds: ["ejemplo-h-dientes", "ejemplo-h-ropa", "ejemplo-h-leer"], reminder: null, status: "active" as const };
  const index = <T extends { id: string }>(items: T[]) => Object.fromEntries(items.map((item) => [item.id, item]));
  return { ...emptySnapshot(), habits: index(habits), habitLogs: index(habitLogs), routines: index([night]), tasks: index(tasks), blocks: index(blocks), notes: index(notes), events: index(events), projects: index([
    project("trimestre", "Cierre del trimestre", 10, { category: "Trabajo", targetDate: addDays(today, 7) }),
    project("viaje", "Fin de semana en Valencia", 5, { category: "Personal", shape: "triangle", tone: "sage" }),
  ]) };
}
