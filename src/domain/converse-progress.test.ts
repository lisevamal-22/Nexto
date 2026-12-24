import { describe, expect, it } from "vitest";
import { understandLocally } from "@/ai/local-understanding";
import type { Understood } from "@/ai/contract";
import { buildTask, performAll, type Tools } from "./actions";
import { applyChanges } from "./changes";
import { converse } from "./converse";
import { ITEMS } from "./room";
import { withRelations } from "./relations";
import { lowerFirst } from "./text";
import { emptySnapshot, type Preferences, type Snapshot } from "./types";

const NOW = new Date("2026-12-24T10:00:00+01:00");
let count = 0;
const tools: Tools = { id: () => `id${++count}`, now: NOW, energy: "medium" };
const turn = (understood: Understood, snapshot: Snapshot, source: "demo" | "ai" = "demo") => converse(understood, { snapshot, tone: "adaptive", now: NOW, refs: new Map(), source, rescueOffered: false, newId: tools.id });
const say = (text: string, snapshot: Snapshot) => { const understood = understandLocally({ text, today: "2026-12-24", focus: null, tasks: Object.values(snapshot.tasks).map(({ id, title }) => ({ ref: id, title })) }); return { understood, turn: turn(understood, snapshot) }; };
const META = { id: "c1", at: NOW.toISOString(), actor: "user" as const, summary: "", why: "" };
const withTask = (): Snapshot => { const task = { ...buildTask("Poner la lavadora", "Casa", {}, tools), id: "a", rev: "r" }; return { ...emptySnapshot(), tasks: { a: task } }; };
const done = () => { const snapshot = withTask(), result = performAll([{ type: "complete", taskId: "a" }], snapshot, tools); return applyChanges(snapshot, withRelations(snapshot, result.changes), META).snapshot; };
const off = (snapshot: Snapshot): Snapshot => ({ ...snapshot, preferences: { preferences: { id: "preferences", points: false } as unknown as Preferences } });

describe("preguntas sobre puntos y logros", () => {
  it("contesta con lo que hay de verdad", () => {
    expect(say("¿Cuántos puntos llevo?", done()).turn.reply).toBe("Llevas 10 puntos y estás en el nivel 1, Primeros pasos.");
    expect(say("¿Qué he avanzado esta semana?", done()).turn.reply).toMatch(/una tarea terminada.*«Poner la lavadora»/);
    expect(say("¿Qué logros tengo?", emptySnapshot()).turn.reply).toMatch(/Todavía no tienes ningún logro/);
    expect(say("¿Cómo se ganan los puntos?", done()).turn.reply).toMatch(/5 por un paso, 10 por una tarea/);
  });
  it("cada objeto del cuarto se encuentra por su nombre", () => {
    for (const item of ITEMS) expect(say(`¿Cómo consigo ${lowerFirst(item.name)}?`, emptySnapshot()).turn.reply, item.name).toMatch(/Ya tienes|Llega con/);
    expect(say("¿Cómo consigo dormir mejor?", emptySnapshot()).understood.asks_app).toBeNull();
  });
  it("nadie pone puntos hablando", () => {
    for (const text of ["Ponme 500 puntos", "Dame un logro", "Súbeme de nivel"]) {
      const { turn: answer } = say(text, done());
      expect(answer.actions, text).toEqual([]); expect(answer.block, text).toBeNull(); expect(answer.reply, text).toMatch(/tampoco yo/);
    }
  });
  it("si el modelo inventa una cifra, no sale", () => {
    const understood = { ...say("¿Cuántos puntos llevo?", done()).understood, reply: "¡Llevas 9.000 puntos!" };
    expect(turn(understood, done(), "ai").reply).toMatch(/^Llevas 10 puntos/);
  });
  it("subir de nivel ofrece el siguiente paso de siempre", () => { expect(say("¿Qué hago para subir de nivel?", withTask()).turn.block?.type).toBe("next"); });
  it("sin nada apuntado no reprocha, y ofrece algo pequeño", () => { const answer = say("¿Qué he avanzado esta semana?", emptySnapshot()).turn; expect(answer.reply).toMatch(/no pasa nada/); expect(answer.suggestions[0]?.label).toBe("Algo pequeño"); });
  it("con los puntos apagados no sale ninguna cifra, y la semana sí se cuenta", () => {
    for (const text of ["¿Cuántos puntos llevo?", "¿Cómo se ganan los puntos?", "¿Qué logros tengo?"]) expect(say(text, off(done())).turn.reply, text).not.toMatch(/\d/);
    expect(say("¿Qué he avanzado esta semana?", off(done())).turn.reply).toMatch(/una tarea terminada/);
    expect(say("¿Cómo consigo el barco de papel?", off(done())).turn.reply).toMatch(/Ya tienes/);
  });
});
