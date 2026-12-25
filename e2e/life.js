import { data } from "./data";
import { put, TODAY } from "./helpers";

const LONG = "Preparar la documentación de la renovación del seguro del hogar con Supercalifragilisticoespialidosamente S.A.";
export const PAGES = ["/", "/desbloquear", "/tareas", "/tareas?vista=todas", "/tareas?vista=proyectos", "/tareas/larga", "/tareas/proyecto/grande", "/calendario?vista=dia", "/calendario?vista=semana", "/calendario?vista=mes", "/habitos", "/habitos?vista=ritmo", "/habitos/lento", "/habitos/rutina/calma", "/ajolote", "/analisis", "/analisis?vista=tareas", "/analisis?vista=tiempo", "/analisis?vista=observaciones", "/analisis/informe", "/avisos", "/rescate", "/empezar/larga", "/empezar/habito/lento", "/empezar/rutina/calma", "/repaso?de=dia", "/repaso?de=semana", "/configuracion", "/configuracion/sobre-ti", "/configuracion/tiempo", "/configuracion/asistente", "/configuracion/habitos", "/configuracion/avisos", "/configuracion/ajolote", "/configuracion/apariencia", "/configuracion/datos"];
/** A full life with the names that break layouts: very long, and with a word that cannot be cut. */
export async function full(page) {
  const base = { rev: "1", createdAt: "2026-12-20T09:00:00.000Z", example: false };
  const all = data(TODAY, 40), habit = all.habits[0], routine = all.routines[0], project = all.projects[0];
  await put(page, all);
  await put(page, {
    projects: [{ ...project, ...base, id: "grande", name: LONG, status: "active", completedAt: null }],
    tasks: [{ ...base, id: "larga", title: LONG, description: LONG, category: "Personal", projectId: "grande", tags: ["supercalifragilisticoespialidoso"], notes: LONG, priority: 3, prioritySource: "user", deadline: TODAY, deadlineConfirmed: true, estimateMin: 45, actualMin: null, energy: "medium", startDifficulty: 2, microactions: [1, 2, 3].map((n) => ({ id: `m${n}`, title: `${LONG} ${n}`, minutes: 5, doneAt: null })), status: "todo", postponedUntil: null, dependsOn: [], repeat: null, appointment: false, completedAt: null, source: "chat" }],
    blocks: [{ ...base, id: "rato", taskId: "larga", day: TODAY, start: "12:00", minutes: 45 }, { ...base, id: "rato2", taskId: "larga", day: TODAY, start: "12:15", minutes: 30 }],
    habits: [{ ...habit, ...base, id: "lento", name: LONG, status: "active" }],
    routines: [{ ...routine, ...base, id: "calma", name: LONG, habitIds: ["lento", ...routine.habitIds], status: "active" }],
  });
}
