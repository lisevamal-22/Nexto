import { describe, expect, it } from "vitest";
import { organizeLocally, readWhen, splitIdeas } from "@/ai/local-parser";
import { normalize } from "@/ai/contract";
import { applyChanges, canUndo, undoChange } from "./changes";
import { addDays, dayOf, instantAt, nextWeekday } from "./dates";
import { rankTasks } from "./next-move";
import { needsUrgentHelp } from "./safety";
import { currentStep, insertStep, smallerStep } from "./steps";
import { looksDuplicate } from "./text";
import { emptySnapshot, type ActivityEvent, type Task } from "./types";

const TODAY = "2026-12-24"; // jueves
const NOW = new Date("2026-12-24T09:00:00Z");
const task = (over: Partial<Task>): Task => ({
  id: "t", rev: "", createdAt: "2026-12-20T09:00:00Z", example: false, title: "Tarea", description: "", category: "Personal", projectId: null, tags: [], notes: "", priority: null, prioritySource: null,
  deadline: null, deadlineConfirmed: false, appointment: false, estimateMin: 20, actualMin: null, energy: "medium", startDifficulty: 2, status: "todo", postponedUntil: null,
  microactions: [], dependsOn: [], repeat: null, completedAt: null, ...over });
const rank = (tasks: Task[], energy: "low" | "medium" | "high" = "medium", extra: { events?: ActivityEvent[]; skipped?: Set<string> } = {}) =>
  rankTasks({ tasks: Object.fromEntries(tasks.map((item) => [item.id, item])), events: extra.events ?? [], energy, now: NOW, skipped: extra.skipped });
const types = (text: string) => organizeLocally(text, TODAY, "adaptive").items.map((item) => item.type);

describe("clasificación en modo demo", () => {
  it.each([
    ["Tengo que llamar al dentista y comprar pan. Me preocupa no llegar a fin de mes. Me gustaría hacer más deporte algún día", ["task", "task", "concern", "intention"]],
    ["tengo que mandar el informe el viernes, comprar leche y huevos, estoy agobiada con todo y a ver si llamo a mi hermana", ["task", "task", "concern", "intention"]],
    ["Estoy agobiado porque tengo que entregar la memoria mañana", ["concern", "task"]],
    ["Organizar el viaje a Lisboa", ["project"]],
    ["El código del portal es 4471", ["info"]],
    ["dentista el martes a las 17:30", ["task"]],
    ["- pagar la luz\n- renovar el DNI", ["task", "task"]],
    ["Hola", []],
  ])("%s", (text, expected) => expect(types(text)).toEqual(expected));

  it("quita la fecha del título y la guarda", () => {
    const [item] = organizeLocally("Tengo que llamar al médico mañana", TODAY, "adaptive").items;
    expect(item).toMatchObject({ title: "Llamar al médico", deadline: "2026-12-25", deadline_explicit: true });
    expect(item!.first_step).toBeTruthy();
  });
  it.each([["Renovar el pasaporte antes del 10 de enero", "Renovar el pasaporte"], ["Tengo que pagar la luz antes del viernes", "Pagar la luz"], ["Enviar la solicitud hasta el día 30", "Enviar la solicitud"]])("título limpio: %s", (text, title) =>
    expect(organizeLocally(text, TODAY, "adaptive").items[0]!.title).toBe(title));
  it("un proyecto se llama como lo que es, sin el «quiero»", () => expect(organizeLocally("Quiero organizar la mudanza", TODAY, "adaptive").items[0]).toMatchObject({ type: "project", title: "Organizar la mudanza" }));
  it("no parte enumeraciones", () => expect(splitIdeas("comprar pan, leche y huevos")).toEqual(["comprar pan, leche y huevos"]));
  it.each([
    ["informe para el lunes", "2026-12-28", null], ["cita el jueves", "2026-12-31", null], ["pasarla al viernes", "2026-12-25", null], ["pagar antes del 5 de enero", "2027-01-05", null],
    ["reunión a las 5 de la tarde", TODAY, "17:00"], ["correr por la mañana", null, null], ["yoga pasado mañana a las 9 y media", "2026-12-26", "09:30"],
  ])("fecha: %s", (text, day, time) => expect(readWhen(text, TODAY)).toMatchObject({ day, time }));
});

describe("siguiente paso", () => {
  const report = task({ id: "report", title: "Preparar el informe", energy: "high", startDifficulty: 3, priority: 3, estimateMin: 60, microactions: [{ id: "m", title: "x", minutes: 10, doneAt: null }] });
  const laundry = task({ id: "laundry", title: "Poner la lavadora", energy: "low", startDifficulty: 1, priority: 1, estimateMin: 10, microactions: [{ id: "m", title: "x", minutes: 5, doneAt: null }] });

  it("la energía cambia la recomendación, y el motivo la acompaña", () => {
    expect(rank([report, laundry], "high")[0]!.task.id).toBe("report");
    const low = rank([report, laundry], "low")[0]!;
    expect(low.task.id).toBe("laundry");
    expect(low.reason).toMatch(/poca energía/);
  });
  it("excluye lo hecho, archivado, pospuesto, bloqueado y las citas", () => {
    const ids = rank([
      task({ id: "ok" }), task({ id: "done", status: "done" }), task({ id: "gone", status: "archived" }), task({ id: "later", postponedUntil: "2026-12-25T08:00:00Z" }),
      task({ id: "blocked", dependsOn: [{ taskId: "ok", confirmed: true }] }), task({ id: "maybe", dependsOn: [{ taskId: "ok", confirmed: false }] }), task({ id: "cita", appointment: true }),
    ]).map((candidate) => candidate.task.id);
    expect(ids.sort()).toEqual(["maybe", "ok"]);
  });
  it("una fecha sin confirmar no pesa", () => {
    const [plainTask] = rank([task({})]), [guessed] = rank([task({ deadline: TODAY })]), [real] = rank([task({ deadline: TODAY, deadlineConfirmed: true })]);
    expect(guessed!.score).toBe(plainTask!.score);
    expect(real!.score).toBeGreaterThan(plainTask!.score);
  });
  it("no repite lo que se ha pasado por alto", () => {
    const first = rank([report, laundry])[0]!.task.id;
    expect(rank([report, laundry], "medium", { skipped: new Set([first]) })[0]!.task.id).not.toBe(first);
    expect(rank([report, laundry], "medium", { skipped: new Set(["report", "laundry"]) })).toEqual([]);
  });
  it("aprende de lo real y nunca de los ejemplos", () => {
    const events = (example: boolean) => Array.from({ length: 6 }, (_, i): ActivityEvent => ({ id: `${i}`, rev: "", createdAt: "2026-12-23T09:00:00Z", example, type: "task_done", taskId: null, category: "Personal", energy: "medium", minutes: null }));
    expect(rank([task({})], "medium", { events: events(false) })[0]!.factors.preference).toBeGreaterThan(0);
    expect(rank([task({})], "medium", { events: events(true) })[0]!.factors.preference).toBe(0);
  });
});

describe("pasos", () => {
  it("cada reducción es más corta, no se repite y termina", () => {
    let current = task({ title: "Limpiar la cocina", estimateMin: 30 });
    const seen: string[] = [];
    let minutes = currentStep(current).minutes;
    for (let step = smallerStep(current); step; step = smallerStep(current)) {
      expect(step.minutes).toBeLessThan(minutes);
      expect(seen).not.toContain(step.title);
      seen.push(step.title); minutes = step.minutes;
      current = insertStep(current, step, `s${seen.length}`);
      expect(currentStep(current).title).toBe(step.title);
    }
    expect(seen.length).toBeGreaterThan(1);
  });
});

describe("deshacer", () => {
  const meta = (id: string) => ({ id, at: "", actor: "assistant" as const, summary: "", why: "" });
  it("vuelve al estado anterior y protege los cambios posteriores", () => {
    const start = emptySnapshot();
    const one = applyChanges(start, { tasks: { t: task({}) } }, meta("c1"));
    const two = applyChanges(one.snapshot, { tasks: { t: { ...task({}), title: "Otra" } } }, meta("c2"));
    expect(canUndo(two.snapshot, one.entry)).toBe(false);
    const back = undoChange(two.snapshot, two.entry)!;
    expect(back.snapshot.tasks.t!.title).toBe("Tarea");
    expect(undoChange(back.snapshot, one.entry)!.snapshot).toEqual(start);
    expect(undoChange(back.snapshot, back.entry)).toBeNull();
  });
  it("recupera lo borrado", () => {
    const one = applyChanges(emptySnapshot(), { tasks: { t: task({}) } }, meta("c1"));
    const gone = applyChanges(one.snapshot, { tasks: { t: null } }, meta("c2"));
    expect(gone.snapshot.tasks).toEqual({});
    expect(undoChange(gone.snapshot, gone.entry)!.snapshot.tasks.t!.title).toBe("Tarea");
  });
});

describe("respuesta de la IA", () => {
  it("corrige valores fuera de rango y dependencias imposibles", () => {
    const base = organizeLocally("comprar pan", TODAY, "direct").items[0]!;
    const { items } = normalize({ urgent_help: false, reply: " hola ", items: [
      { ...base, title: " " }, { ...base, priority: 9, estimate_min: 9999, deadline: "2026-02-31", time: "10:00" }, { ...base, depends_on: 1 }, { ...base, depends_on: 3 }] });
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ priority: 3, estimate_min: 480, deadline: null, time: null });
    expect(items[1]!.depends_on).toBe(0);
    expect(items[2]!.depends_on).toBeNull();
  });
});

describe("fechas, duplicados y ayuda urgente", () => {
  it("usa el día de Madrid y aguanta el cambio de hora", () => {
    expect(dayOf(new Date("2026-12-24T23:30:00Z"))).toBe("2026-12-25");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(nextWeekday(TODAY, 4)).toBe("2026-12-31");
    expect(instantAt("2026-12-25", 7)).toBe("2026-12-25T06:00:00.000Z");
    expect(instantAt("2026-07-01", 7)).toBe("2026-07-01T05:00:00.000Z");
  });
  it("detecta duplicados sin exagerar", () => {
    expect(looksDuplicate("Llamar al dentista", "llamar dentista")).toBe(true);
    expect(looksDuplicate("Llamar al dentista", "Llamar a mi madre")).toBe(false);
  });
  it.each([["no quiero seguir viviendo", true], ["he pensado en el suicidio", true], ["quiero hacerme daño", true], ["este informe me va a matar", false], ["ahorrar para el fondo de emergencia", false]])("%s", (text, expected) => expect(needsUrgentHelp(text)).toBe(expected));
});
