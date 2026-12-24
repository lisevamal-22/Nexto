import { describe, expect, it } from "vitest";
import { normalizeUnderstood, type Understood } from "@/ai/contract";
import { understandLocally } from "@/ai/local-understanding";
import { buildTask, performAll, type Tools } from "./actions";
import { applyChanges, type Changes } from "./changes";
import { converse } from "./converse";
import { relatedHabits } from "./converse-habits";
import { buildHabit, buildRoutine } from "./habit-actions";
import { ruleOf } from "./habits";
import { withRelations } from "./relations";
import { emptySnapshot, type Habit, type Snapshot, type Task } from "./types";

const NOW = new Date("2026-12-24T09:00:00Z"), TODAY = "2026-12-24";
let count = 0;
const tools: Tools = { id: () => `x${++count}`, now: NOW, energy: "medium" };
const habit = (id: string, name: string, over: Parameters<typeof buildHabit>[2] = {}): Habit => ({ ...buildHabit(name, ruleOf({ kind: "weekly" }), over, emptySnapshot(), tools), id, rev: "r1" });
const task = (id: string, title: string): Task => ({ ...buildTask(title, "Personal", {}, tools), id, rev: "r1" });
const world = (habits: Habit[], tasks: Task[] = [], steps?: string[]): Snapshot => ({ ...emptySnapshot(), habits: Object.fromEntries(habits.map((item) => [item.id, item])), tasks: Object.fromEntries(tasks.map((item) => [item.id, item])), ...(steps ? { routines: { r: { ...buildRoutine("Antes de dormir", { habitIds: steps }, tools), id: "r" } } } : {}) });
const refsOf = (snapshot: Snapshot) => new Map([...Object.keys(snapshot.tasks), ...Object.keys(snapshot.habits), ...Object.keys(snapshot.routines)].map((id) => [id, id]));
const turnOf = (understood: Understood, snapshot: Snapshot, source: "demo" | "ai" = "demo") => converse(understood, { snapshot, tone: "adaptive", now: NOW, refs: refsOf(snapshot), source, rescueOffered: false, newId: tools.id });
const say = (text: string, snapshot = world([])) => turnOf(understandLocally({ text, today: TODAY, focus: null, tasks: Object.values(snapshot.tasks).map(({ id, title }) => ({ ref: id, title })), habits: Object.values(snapshot.habits).map(({ id, name }) => ({ ref: id, title: name })), routines: Object.values(snapshot.routines).map(({ id, name }) => ({ ref: id, name })) }), snapshot);
const after = (snapshot: Snapshot, changes: Changes) => applyChanges(snapshot, withRelations(snapshot, changes), { id: "c", at: "", actor: "assistant", summary: "", why: "" }).snapshot;

describe("hablar de hábitos", () => {
  it("12. «hoy he leído 10 páginas» suma en el mismo hábito", () => {
    const snapshot = world([habit("leer", "Leer", { measure: { target: 20, unit: "páginas" } })]);
    const turn = say("Hoy he leído 10 páginas", snapshot);
    expect(turn.actions).toEqual([{ type: "habit_log", habitId: "leer", day: TODAY, what: { do: "add", amount: 10 } }]);
    expect(turn.reply).toBe("Apuntado en «Leer»: 10 de 20 páginas. Eso cuenta.");
    const next = after(snapshot, performAll(turn.actions, snapshot, tools).changes);
    expect(next.habitLogs[`leer@${TODAY}`]).toMatchObject({ state: "partial" });
    expect(Object.keys(next.habits)).toEqual(["leer"]);
    expect(say("He leído 10 minutos", snapshot).block?.type).toBe("choice");
  });
  it("ayer es ayer", () => {
    expect(say("Ayer me lavé el pelo", world([habit("p", "Lavarme el pelo")])).actions).toMatchObject([{ day: "2026-12-23", what: { do: "done" } }]);
  });
  it("crea con frecuencia, pregunta sin ella y no repite uno que existe", () => {
    expect(say("Quiero estudiar inglés tres veces por semana").actions).toMatchObject([{ type: "habit", name: "Estudiar inglés", rule: { kind: "weekly", times: 3 } }]);
    const ask = say("Quiero crear el hábito de meditar");
    expect(ask.actions).toEqual([]);
    expect(ask.block?.type === "choice" && ask.block.options).toHaveLength(3);
    const again = say("Quiero leer cada día", world([habit("l", "Leer")]));
    expect(again.actions).toEqual([]);
    expect(again.block).toMatchObject({ type: "confirm", action: { type: "habit_plan", habitId: "l" } });
    expect(say("Quiero estudiar inglés tres veces por semana", world([], [task("t", "Estudiar inglés")])).block?.type).toBe("choice");
  });
  it("13. «debería hacer más ejercicio» no crea nada", () => {
    const turn = say("Creo que debería hacer más ejercicio");
    expect(turn.actions).toEqual([]);
    expect(turn.block?.type).toBe("choice");
    expect(turn.reply.match(/\?/g)).toHaveLength(1);
  });
  it("si puede ser una tarea o un hábito, pregunta", () => {
    const turn = say("He salido a caminar", world([habit("c", "Caminar")], [task("t", "Salir a caminar un rato")]));
    expect(turn.actions).toEqual([]);
    expect(turn.block?.type === "choice" && turn.block.options.map((item) => item.label)).toEqual(["El hábito «Caminar»", "La tarea «Salir a caminar un rato»", "En los dos sitios"]);
    expect(say("Fregar el suelo una vez por semana").block?.type).toBe("choice");
  });
  it("las tareas siguen siendo tareas", () => {
    const snapshot = world([habit("l", "Leer")], [task("inf", "Escribir el informe")]);
    expect(say("He terminado el informe", snapshot).actions).toEqual([{ type: "complete", taskId: "inf" }]);
    expect(say("Tengo que comprar pan", snapshot).actions[0]?.type).toBe("create");
  });
  it("14. la frecuencia espera aunque el modelo diga que ya está confirmada", () => {
    const snapshot = world([habit("l", "Leer")]);
    const claimed: Understood = { ...understandLocally({ text: "hola", today: TODAY, focus: null, tasks: [] }), local: undefined, reply: "Ya lo he cambiado, me lo confirmaste.", habit_actions: [{ intent: "frequency", refs: ["l", "inventada"], name: "Leer", frequency: ruleOf({ kind: "weekdays", days: [1, 9] }), amount: null, unit: null, partial: false, date: null, time: null, part: null, steps: [], unsure: false }] };
    const turn = turnOf(normalizeUnderstood(claimed, new Set(["l"])), snapshot, "ai");
    expect(turn.actions).toEqual([]);
    expect(turn.block).toMatchObject({ type: "confirm", action: { type: "habit_plan", rule: { days: [1] } } });
    expect(turn.reply).not.toContain("Ya lo he cambiado");
  });
  it("con la medicación no propone hacer menos ni saltársela", () => {
    const snapshot = world([habit("m", "Tomar la medicación")]);
    expect(say("Ya me he tomado la medicación", snapshot).actions).toMatchObject([{ type: "habit_log", what: { do: "done" } }]);
    for (const text of ["Me cuesta tomar la medicación", "Pausa la medicación", "Quiero tomar la medicación cada 2 días", "Todavía no he tomado la medicación"]) {
      const turn = say(text, snapshot);
      expect(turn.actions, text).toEqual([]);
      expect(turn.block?.type, text).not.toBe("confirm");
      expect(JSON.stringify(turn), text).not.toMatch(/Hoy no|mínim/);
    }
  });
  it("rutinas: crear pregunta por los pasos, y cambiarlas se confirma", () => {
    const fresh = say("Créame una rutina para antes de dormir");
    expect(fresh.actions).toEqual([]);
    expect(fresh.block?.type === "choice" && fresh.block.options[0]!.effect).toMatchObject({ do: "act", action: { type: "routine", name: "Antes de dormir", part: "evening" } });
    const snapshot = world([habit("a", "Leer"), habit("b", "Estirar")], [], ["a", "b"]);
    expect(say("Quita leer de la rutina de antes de dormir", snapshot).block).toMatchObject({ type: "confirm", action: { habits: [{ id: "b" }] } });
    expect(say("Pon estirar antes de leer en la rutina de antes de dormir", snapshot).block).toMatchObject({ type: "confirm", action: { habits: [{ id: "b" }, { id: "a" }] } });
    expect(say("Añade beber agua a la rutina de antes de dormir", snapshot).block).toMatchObject({ type: "confirm", action: { habits: [{ id: "a" }, { id: "b" }, { name: "Beber agua" }] } });
  });
  it("«¿qué hábito me va bien ahora?» lo elige la app", () => {
    expect(say("¿Qué hábito me va bien ahora?", world([habit("l", "Leer")])).block).toEqual({ type: "next", taskId: null, habitId: "l", status: "open" });
    expect(say("¿Qué hábito me va bien ahora?").reply).toMatch(/Todavía no tienes hábitos/);
  });
  it("a la IA solo van los hábitos de los que se habla", () => {
    const snapshot = world([habit("l", "Leer"), habit("p", "Lavarme el pelo")], [], ["l"]);
    expect(relatedHabits("hoy he leído", snapshot, NOW).habits.map(({ id }) => id)).toEqual(["l"]);
    expect(relatedHabits("tengo que comprar pan", snapshot, NOW)).toEqual({ habits: [], routines: [] });
  });
});
