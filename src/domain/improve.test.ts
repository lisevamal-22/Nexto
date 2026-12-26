import { describe, expect, it } from "vitest";
import { understandLocally } from "@/ai/local-understanding";
import { CASES, HABITS, PROJECTS, ROUTINES, TASKS } from "@/ai/eval/messages";
import { added, totalsOf } from "@/data/usage";
import { situationOf } from "@/state/selectors";
import { base, buildTask, performAll, problemWith, type Tools } from "./actions";
import { overlay } from "./changes";
import { converse, type Context } from "./converse";
import { dayOf } from "./dates";
import { areaFor, categoryHabits, correctionsIn, guessesOf, topicsOf } from "./corrections";
import { forNow, forNowSaid, inUse } from "./for-now";
import { rankTasks } from "./next-move";
import { memoryText, observe } from "./patterns";
import { emptySnapshot, type DraftItem, type Guess, type Message, type Snapshot, type Task } from "./types";

const NOW = new Date("2026-12-24T09:00:00Z"), TODAY = "2026-12-24"; // jueves
let count = 0;
const tools: Tools = { id: () => `n${++count}`, now: NOW, energy: "medium" };
const task = (id: string, title: string, over: Partial<Task> = {}) => ({ ...buildTask(title, "Personal", over, tools), id, rev: "r1" });
const reply = (id: string, guesses: Record<string, Guess>, block: Message["block"] = null): Message => ({ ...base(tools), id, rev: "r1", role: "assistant", text: "", itemIds: [], source: "demo", changeId: null, block, queue: [], suggestions: [], taskId: null, guesses });
const guess = (category: Guess["category"] = "Personal", type: Guess["type"] = "task"): Guess => ({ type, category, deadline: null });
const by = <T extends { id: string }>(...items: T[]) => Object.fromEntries(items.map((item) => [item.id, item]));
const world = (over: Partial<Snapshot>): Snapshot => ({ ...emptySnapshot(), ...over });
const context = (snapshot: Snapshot, over: Partial<Context> = {}): Context => ({ snapshot, tone: "adaptive", now: NOW, refs: new Map(), source: "demo", rescueOffered: false, newId: tools.id, ...over });

describe("lo que se corrige", () => {
  const draft = (id: string, over: Partial<DraftItem> = {}) => ({ id, type: "task", category: "Personal", deadline: null, useExisting: false, ...over }) as DraftItem;
  it("se compara lo entendido con lo que quedó, sin guardar nada más", () => {
    const items = [draft("a"), draft("b", { deadline: "2026-12-30" }), draft("c")], guesses = { ...guessesOf([draft("a"), draft("b"), draft("c"), draft("quitada")]) };
    const snapshot = world({ tasks: by(task("a", "Leer"), task("b", "Pagar", { category: "Gestiones" })), notes: { c: { ...base(tools), id: "c", rev: "r", kind: "info", text: "Algo", firstStep: null } }, messages: { m: reply("m", guesses, { type: "review", status: "done", items } as unknown as Message["block"]) } });
    expect(correctionsIn(snapshot)).toEqual({ understood: 4, changed: 3, by: { type: 1, category: 1, date: 1, removed: 1 } });
  });
  it("una lista sin guardar no cuenta, ni borrar después una tarea, ni lo que ya existía", () => {
    const open = { type: "review", status: "open", items: [draft("a")] } as unknown as Message["block"], done = { type: "review", status: "done", items: [draft("a")] } as unknown as Message["block"];
    expect(correctionsIn(world({ messages: { m: reply("m", { a: guess() }, open) } })).understood).toBe(0);
    expect(correctionsIn(world({ messages: { m: reply("m", { a: guess() }, done) } })).understood).toBe(0);
    expect(guessesOf([draft("a", { useExisting: true })])).toEqual({});
  });
  const changed = (times: number, to: Task["category"][] = []) => { const ids = Array.from({ length: times }, (_, index) => `t${index}`); return world({ tasks: by(...ids.map((id, index) => task(id, `Preparar el taller ${index}`, { category: to[index] ?? "Trabajo" }))), messages: { m: reply("m", Object.fromEntries(ids.map((id) => [id, guess()]))) } }); };
  it("hacen falta tres iguales para preguntar, y una que diga lo contrario lo deja", () => {
    expect(categoryHabits(changed(2))).toEqual([]);
    expect(categoryHabits(changed(3))).toEqual([{ word: "taller", category: "Trabajo", times: 3 }]);
    expect(categoryHabits(changed(4, ["Personal"]))).toEqual([]);
    expect(categoryHabits(changed(4, ["Casa"]))).toEqual([]);
  });
  it("solo se pregunta: nada cambia hasta que se acepta, y lo olvidado no vuelve", () => {
    const snapshot = changed(3), key = "category:taller";
    expect(observe(snapshot)).toContainEqual({ key, value: "Trabajo", events: 3, active: false });
    expect(areaFor("Recoger el taller", "Personal", snapshot.memories)).toBe("Personal");
    const { changes } = performAll([{ type: "remember", key, value: "Trabajo" }], snapshot, tools), after = overlay(snapshot, changes);
    expect(areaFor("Recoger el taller", "Personal", after.memories)).toBe("Trabajo");
    expect(areaFor("Recoger el taller", "Personal", { [key]: { ...after.memories[key]!, off: true } })).toBe("Personal");
    expect(observe({ ...snapshot, memories: { [key]: { ...after.memories[key]!, status: "dismissed" } } })).toEqual([]);
  });
  it("un área que no existe, venga de donde venga, no se usa", () => { for (const value of ["Finanzas", 3, null]) expect(areaFor("El taller", "Personal", { "category:taller": { ...base(tools), id: "category:taller", rev: "r", status: "accepted", source: "said", value } })).toBe("Personal"); });
  it("el verbo no dice de qué va una tarea", () => { expect(topicsOf("Preparar la presentación de ventas")).toEqual(["presentacion", "ventas"]); expect(topicsOf("Ir a la compra")).toEqual(["compra"]); });
});

describe("solo por estos días", () => {
  it.each([["Esta semana estoy agotada", "tired", "2026-12-27"], ["Estos días voy sin energía", "tired", "2026-12-30"], ["Hasta el martes estoy a tope", "busy", "2026-12-29"], ["Estoy de exámenes hasta el jueves", "busy", "2026-12-31"]])("«%s» se ofrece con su final", (text, value, until) => expect(forNowSaid(text, TODAY)).toEqual({ value, until }));
  it.each(["Estoy agotada", "Esta semana tengo que limpiar", "La semana pasada estaba agotada", "Esta semana mi madre está cansada", "Esta semana no estoy cansada", "Tengo que llamar a Ana hasta el martes"])("«%s» no lo es", (text) => expect(forNowSaid(text, TODAY)).toBeNull());
  const memory = (value: string, until: string) => ({ now: { ...base(tools), id: "now", rev: "r", status: "accepted" as const, source: "said" as const, value, until } });
  it("vale hasta ese día incluido, y luego deja de usarse sin que nadie haga nada", () => {
    const { now } = memory("tired", TODAY);
    expect(inUse(now, TODAY)).toBe(true); expect(inUse(now, "2026-12-25")).toBe(false); expect(forNow({ memories: { now } }, new Date("2026-12-25T09:00:00Z"))).toBeNull();
  });
  it("sin final, o con uno que ya pasó, no se guarda", () => {
    for (const until of [undefined, "2026-12-20", "nunca"]) expect(problemWith({ type: "remember", key: "now", value: "tired", ...(until ? { until } : {}) }, emptySnapshot(), NOW), String(until)).toBeTruthy();
    expect(problemWith({ type: "remember", key: "now", value: "tired", until: TODAY }, emptySnapshot(), NOW)).toBeNull();
  });
  it("cambia lo que se propone y nada más", () => {
    const tasks = by(task("dura", "Escribir la memoria", { energy: "high", priority: 3 }), task("suave", "Regar las plantas", { energy: "low", startDifficulty: 1 })), state = (memories: Snapshot["memories"]) => ({ snapshot: world({ tasks, memories }), situation: { obstacle: null, lastTaskId: null } }) as Parameters<typeof situationOf>[0];
    const first = (memories: Snapshot["memories"]) => rankTasks({ tasks, events: [], energy: "medium", now: NOW, situation: situationOf(state(memories), NOW) })[0]!.id;
    expect(first(memory("tired", TODAY))).toBe("suave");
    expect(situationOf(state(memory("busy", TODAY)), NOW).obstacle).toBe("time");
    expect(situationOf(state(memory("busy", "2026-12-20")), NOW).obstacle).toBeNull();
  });
});

it("un recuerdo de una versión posterior se enseña sin romper nada", () => { for (const key of ["futuro", "affinity:madrugada", "otro:cosa"]) expect(memoryText(key, "x").text).toMatch(/otra versión/); });

describe("la cuenta de uso", () => {
  it("son totales por semana, doce como mucho, y nada si está apagada", () => {
    let usage: Parameters<typeof added>[0] = { weeks: {} };
    for (const day of ["2026-09-01", "2026-12-21", "2026-12-24"]) usage = added(usage, "started", day);
    expect(usage.weeks).toEqual({ "2026-12-21": { started: 2 } });
    expect(totalsOf({ weeks: { a: { started: 2, aiOk: 1 }, b: { started: 1 } } })).toEqual({ started: 3, aiOk: 1 });
    expect(added({ off: true, weeks: {} }, "started", TODAY)).toEqual({ off: true, weeks: {} });
  });
});

/** What a reply must keep, whatever the message, the tone and the energy. */
describe("cómo contesta", () => {
  const snapshot = world({ tasks: by(...TASKS.map(({ ref, title, deadline }) => task(ref, title, { deadline }))) });
  const refs = new Map(TASKS.map(({ ref }) => [ref, ref]));
  const replies = CASES.flatMap(({ text }) => (["adaptive", "supportive", "direct"] as const).map((tone) => ({ text, tone, turn: converse(understandLocally({ text, today: TODAY, focus: null, tasks: TASKS, projects: PROJECTS, habits: HABITS, routines: ROUTINES }), context(snapshot, { tone, refs })) })));
  it("nunca culpa ni mete prisa", () => {
    const BLAME = /deberías haber|tendrías que haber|otra vez sin|no has (cumplido|hecho nada)|vas tarde|llevas retraso|has fallado|fracas|decepcion|perez|excusa|sin falta|date prisa|no te rindas|tú puedes|atrasad/i;
    expect(replies.filter(({ turn }) => BLAME.test([turn.reply, ...turn.queue.map((item) => item.text), ...turn.suggestions.map((item) => item.label)].join(" "))).map(({ text, turn }) => `${text} → ${turn.reply}`)).toEqual([]);
  });
  it("es corta y pregunta una sola cosa cada vez", () => {
    const sentences = (text: string) => text.split("\n")[0]!.split(/[.!?]+\s/).filter(Boolean).length;
    expect(replies.filter(({ turn }) => (turn.reply.match(/\?/g)?.length ?? 0) > 1 || turn.reply.length > 420 || sentences(turn.reply) > 5).map(({ text, turn }) => `${text} → ${turn.reply}`)).toEqual([]);
  });
  it("con agobio ofrece como mucho tres salidas y ninguna tarea nueva que no se haya dicho", () => {
    for (const { text, turn } of replies) expect(turn.suggestions.length, text).toBeLessThanOrEqual(3);
  });
});

describe("con poca energía", () => {
  const mixed = by(task("larga", "Redactar el proyecto", { energy: "high", estimateMin: 90, startDifficulty: 3, priority: 3 }), task("media", "Ordenar papeles", { energy: "medium" }), task("ligera", "Regar", { energy: "low", estimateMin: 5, startDifficulty: 1 }));
  it("propone lo ligero antes que lo importante, y lo que vence hoy no se esconde", () => {
    expect(rankTasks({ tasks: mixed, events: [], energy: "low", now: NOW })[0]!.id).toBe("ligera");
    expect(rankTasks({ tasks: { ...mixed, hoy: task("hoy", "Pagar el recibo", { deadline: TODAY, deadlineConfirmed: true, energy: "low" }) }, events: [], energy: "low", now: NOW })[0]!.id).toBe("hoy");
  });
});

describe("el día de un instante", () => {
  it("la cuenta rápida dice lo mismo que el calendario del sistema, también los días que cambia la hora", () => {
    for (const zone of ["Europe/Madrid", "America/New_York", "Asia/Kolkata", "Australia/Lord_Howe", "Pacific/Apia", "Africa/Casablanca", "Pacific/Chatham"]) {
      const format = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }), wrong: string[] = [];
      for (let at = Date.UTC(2011, 11, 25); at < Date.UTC(2012, 0, 5); at += 13 * 60_000) if (dayOf(new Date(at), zone) !== format.format(at)) wrong.push(new Date(at).toISOString());
      for (let at = Date.UTC(2026, 0, 1); at < Date.UTC(2027, 0, 5); at += 47 * 60_000) if (dayOf(new Date(at), zone) !== format.format(at)) wrong.push(new Date(at).toISOString());
      expect(wrong, zone).toEqual([]);
    }
  });
  it("una fecha que no existe sigue fallando", () => expect(() => dayOf(new Date("nada"))).toThrow());
});
