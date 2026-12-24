import { addDays, dayOf } from "@/domain/dates";
import type { Changes } from "@/domain/changes";
import { estimate, guessCategory } from "@/domain/steps";
import type { ActivityEvent, Note, Task } from "@/domain/types";

/** A believable week. Everything is flagged `example` and can be deleted in one action. */
export function exampleData(now: Date): Changes {
  const today = dayOf(now);
  const created = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const base = (id: string, days: number) => ({ id: `ejemplo-${id}`, rev: "", createdAt: created(days), example: true });
  const task = (id: string, title: string, days: number, over: Partial<Task> = {}): Task => {
    const guess = estimate(title);
    return {
      ...base(id, days), title, description: "", category: guessCategory(title), projectId: null, priority: 2, deadline: null, deadlineConfirmed: false, time: null,
      estimateMin: guess.minutes, actualMin: null, energy: guess.energy, startDifficulty: guess.difficulty, status: "open", postponedUntil: null,
      microactions: [{ id: `ejemplo-${id}-1`, title: guess.first.title, minutes: guess.first.minutes, doneAt: null }], dependsOn: null, completedAt: null, ...over,
    };
  };
  const micro = (id: string, title: string, minutes: number, doneAt: string | null = null) => ({ id: `ejemplo-${id}`, title, minutes, doneAt });
  const hourAgo = new Date(now.getTime() - 3_600_000).toISOString();
  const tasks = [
    task("presentacion", "Preparar la presentación de resultados", 5, { category: "Trabajo", projectId: "ejemplo-trimestre", priority: 3, deadline: addDays(today, 2), deadlineConfirmed: true, estimateMin: 90,
      microactions: [micro("p1", "Reunir los datos en una carpeta", 10, created(1)), micro("p2", "Escribe los tres puntos que no pueden faltar", 10), micro("p3", "Haz la primera diapositiva, fea está bien", 15)] }),
    task("itv", "Llamar al taller por la ITV", 9, { category: "Gestiones", deadline: addDays(today, -2), deadlineConfirmed: true }),
    task("lavadora", "Poner una lavadora", 2, { priority: 1 }),
    task("compra", "Comprar café y detergente", 1),
    task("ingles", "Estudiar inglés", 6, { priority: 1, microactions: [micro("i1", "Abre la app de inglés", 1), micro("i2", "Aprende cinco palabras", 5), micro("i3", "Haz una lección completa", 15)] }),
    task("tarjeta", "Renovar la tarjeta sanitaria", 12, { category: "Gestiones" }),
    task("marta", "Responder a Marta sobre la cena", 1, { deadline: addDays(today, 1), deadlineConfirmed: true, energy: "low", category: "Personal", estimateMin: 5 }),
    task("caminar", "Salir a caminar un rato", 3, { priority: 1 }),
    task("equipo", "Reunión con el equipo", 4, { category: "Trabajo", deadline: today, deadlineConfirmed: true, time: "10:00", estimateMin: 45, microactions: [] }),
    task("fisio", "Fisioterapeuta", 8, { category: "Salud", deadline: today, deadlineConfirmed: true, time: "17:30", estimateMin: 60, microactions: [] }),
    task("plantas", "Regar las plantas", 1, { category: "Casa", status: "done", completedAt: hourAgo, microactions: [] }),
  ];
  const notes: Note[] = [
    { ...base("piscina", 4), kind: "intention", text: "Me gustaría volver a la piscina", firstStep: "Mira qué día de esta semana tienes 20 minutos libres" },
    { ...base("justo", 2), kind: "concern", text: "Me preocupa ir con el tiempo justo en el trabajo", firstStep: null },
    { ...base("portal", 7), kind: "info", text: "El paquete se recoge en la papelería de la esquina", firstStep: null },
  ];
  const events: ActivityEvent[] = [
    { ...base("e1", 1), type: "micro_done", taskId: "ejemplo-presentacion", category: "Trabajo", energy: "medium", minutes: null },
    { ...base("e2", 0), createdAt: hourAgo, type: "task_done", taskId: "ejemplo-plantas", category: "Casa", energy: "medium", minutes: null },
  ];
  const index = <T extends { id: string }>(items: T[]) => Object.fromEntries(items.map((item) => [item.id, item]));
  return { tasks: index(tasks), notes: index(notes), events: index(events), projects: index([{ ...base("trimestre", 10), id: "ejemplo-trimestre", name: "Cierre del trimestre", status: "active" as const, firstSteps: [] }]) };
}
