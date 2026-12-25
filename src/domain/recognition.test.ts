import { describe, expect, it } from "vitest";
import { readCopy, writeCopy } from "@/data/backup";
import { DEFAULT_PREFERENCES } from "@/state/selectors";
import { ACHIEVEMENTS, achievementsOf } from "./achievements";
import { buildProject, buildTask, closeProject, eventFor, finishTask, halfDone, perform, postponeTask, stepDone, type Tools } from "./actions";
import { applyChanges, mergeChanges, undoChange, type ChangeEntry, type Changes } from "./changes";
import { MOODS, moodOf, type Moment } from "./companion";
import { addDays, dayOf, instantAt } from "./dates";
import { buildHabit, buildRoutine, closeRoutine, recordHabit } from "./habit-actions";
import { fitsRhythm, ruleOf } from "./habits";
import { achievementId, LEVELS, levelFor, levelOf, pointsOf, REWARDS, tally } from "./recognition";
import { withRelations } from "./relations";
import { earned, rewardPast } from "./rewards";
import { howItArrives, isAvailable, ITEMS, itemOf, newItems, roomItems, roomText } from "./room";
import { isSensitive } from "./safety";
import { emptySnapshot, PLACES, type EventType, type Habit, type Message, type Snapshot, type Task } from "./types";
import { lineOf, VOICE, type Voice } from "./voice";

const START = "2026-03-02";
let count = 0;
/** A small app without screens: every write goes through the same door as the real one. */
function app(day = START) {
  let snapshot = emptySnapshot(), log: ChangeEntry[] = [], clock = Date.parse(instantAt(day, 10));
  const tools = (energy: Tools["energy"] = "medium"): Tools => ({ id: () => `id${++count}`, now: new Date(clock), energy });
  const write = (changes: Changes) => {
    const complete = withRelations(snapshot, changes), won = earned(snapshot, complete);
    const result = applyChanges(snapshot, complete, { id: `c${++count}`, at: new Date(clock).toISOString(), actor: "user", summary: "", why: "" });
    snapshot = result.snapshot; log = [result.entry, ...log]; clock += 60_000;
    return won;
  };
  const task = (title: string, over: Partial<Task> = {}, steps = 0) => { const made = buildTask(title, "Trabajo", { microactions: Array.from({ length: steps }, (_, index) => ({ id: `${title}-${index}`, title: `Paso ${index}`, minutes: 5, doneAt: null })), ...over }, { ...tools(), id: () => title }); write({ tasks: { [title]: made } }); return title; };
  const now = (id: string) => snapshot.tasks[id]!;
  return {
    get snapshot() { return snapshot; }, get points() { return pointsOf(snapshot.rewards); }, get log() { return log; }, tools, write, task,
    load(next: Snapshot) { snapshot = next; },
    wait(days: number) { clock = Date.parse(instantAt(addDays(dayOf(new Date(clock)), days), 10)); },
    event: (type: EventType, id: string | null = null, energy: Tools["energy"] = "medium") => write({ events: eventFor(type, id ? now(id) : null, tools(energy)) }),
    begin: (id: string) => write({ tasks: { [id]: { ...now(id), status: "doing" } }, events: eventFor("started", now(id), tools()) }),
    step: (id: string, index: number, energy: Tools["energy"] = "medium") => write(stepDone(now(id), `${id}-${index}`, null, tools(energy))),
    untick: (id: string, index: number) => write({ tasks: { [id]: { ...now(id), microactions: now(id).microactions.map((step, at) => (at === index ? { ...step, doneAt: null } : step)) } } }),
    half: (id: string) => write({ tasks: { [id]: { ...now(id), ...halfDone(now(id)) } }, events: eventFor("partial", now(id), tools()) }),
    finish: (id: string) => write(finishTask(now(id), snapshot, tools())),
    reopen: (id: string) => write({ tasks: { [id]: { ...now(id), status: "todo", completedAt: null } } }),
    project(id: string) { write({ projects: { [id]: { ...buildProject(id, {}, snapshot, tools()), id } } }); return id; },
    close: (id: string) => write(closeProject(snapshot.projects[id]!, "done", "keep", snapshot, tools().now.toISOString())),
    habit(id: string, over: Partial<Habit> = {}, rule = ruleOf({ kind: "every", every: 1 })) { write({ habits: { [id]: { ...buildHabit(id, rule, over, snapshot, tools()), id } } }); return id; },
    routine(id: string, habitIds: string[]) { write({ routines: { [id]: { ...buildRoutine(id, { habitIds }, tools()), id } } }); return id; },
    done: (id: string, input: Parameters<typeof recordHabit>[2] = { do: "done" }, energy: Tools["energy"] = "medium") => write(recordHabit(snapshot.habits[id]!, dayOf(new Date(clock)), input, snapshot, tools(energy)) ?? {}),
    undo(entry = log[0]!) { const result = undoChange(snapshot, entry); if (result) snapshot = result.snapshot; return !!result; },
  };
}
const got = (snapshot: Snapshot) => Object.values(snapshot.rewards).filter((reward) => reward.reason === "achievement").map((reward) => reward.sourceId);

describe("1. cantidades", () => {
  it("empezar, paso, medio paso, tarea, hábito, rutina y proyecto dan lo que dice la tabla", () => {
    const one = app(); one.project("p"); one.task("t", { projectId: "p" }, 3); one.task("sola", {}, 0);
    expect(one.begin("t").points).toBe(REWARDS.start);
    expect(one.step("t", 0).points).toBe(5);
    expect(one.half("t").points).toBe(3);
    expect(one.step("t", 1).points).toBe(2);
    expect(one.finish("t").points).toBe(10);
    expect(one.finish("sola").points).toBe(10);
    expect(one.close("p").points).toBe(25);
    one.habit("a"); one.habit("b"); one.routine("r", ["a", "b"]);
    expect(one.done("a", { do: "partial" }).points).toBe(5);
    expect(one.done("a").points).toBe(5);
    expect(one.done("b").points).toBe(25);
    expect(one.points).toBe(2 + 5 + 5 + 10 + 10 + 25 + 10 + 10 + 15);
    expect(one.snapshot.rewards["step:t-0"]).toMatchObject({ category: "Trabajo", projectId: "p", day: START });
  });
  it("un proyecto sin nada hecho no da puntos, ni los ejemplos", () => {
    const one = app(); one.project("p"); expect(one.close("p").points).toBe(0);
    one.task("e", { example: true }, 1); one.begin("e"); one.step("e", 0); one.finish("e");
    expect(one.snapshot.rewards).toEqual({});
  });
});

describe("2 y 3. sin duplicados ni atajos", () => {
  it("reabrir, repetir y volver a terminar no paga dos veces", () => {
    const one = app(); one.task("t", {}, 1);
    for (let index = 0; index < 10; index++) one.begin("t");
    one.step("t", 0); one.finish("t"); const total = one.points;
    expect(total).toBe(17);
    one.reopen("t"); expect(one.points).toBe(total);
    one.finish("t"); one.write({ tasks: { t: one.snapshot.tasks.t! } }); expect(one.points).toBe(total);
  });
  it("como mucho seis pasos por tarea, aunque se borren y se escriban otros", () => {
    const one = app(); one.task("t", {}, 8);
    for (let index = 0; index < 8; index++) one.step("t", index);
    expect(one.points).toBe(30);
    one.write({ tasks: { t: { ...one.snapshot.tasks.t!, microactions: [{ id: "otro", title: "Otro", minutes: 5, doneAt: "2026-03-02T12:00:00Z" }] } } });
    expect(one.points).toBe(30);
  });
  it("cada vez de una tarea que se repite cuenta por su lado", () => {
    const one = app(); one.task("t", { repeat: { kind: "every", days: [], every: 1, monthDay: 1 } }, 1);
    one.finish("t"); const next = Object.values(one.snapshot.tasks).find((task) => task.status === "todo")!;
    one.finish(next.id); expect(one.points).toBe(20);
  });
  it("al terminar un paso, sus trozos no se pagan aparte", () => {
    const one = app(); one.task("t", { microactions: [{ id: "x", title: "Trozo", minutes: 2, doneAt: null, pieceOf: "y" }, { id: "y", title: "Paso", minutes: 9, doneAt: null }] });
    one.write(stepDone(one.snapshot.tasks.t!, "y", null, one.tools())); expect(one.points).toBe(5);
  });
  it("juntar dos tareas no paga otra vez sus pasos", () => {
    const one = app(); one.task("a", {}, 2); one.task("b", {}, 1); one.step("a", 0);
    one.write(perform({ type: "merge", taskId: "b", duplicateId: "a" }, one.snapshot, one.tools()).changes);
    expect(one.points).toBe(5);
  });
});

describe("4 y 5. nada se pierde; corregir sí corrige", () => {
  it("un mes sin venir, archivar, borrar y reabrir dejan los puntos igual", () => {
    const one = app(); one.task("a", {}, 2); one.task("b", {}, 1); one.habit("h");
    one.step("a", 0); one.finish("b"); one.done("h"); const total = one.points;
    one.wait(30); one.reopen("b"); one.write({ tasks: { a: { ...one.snapshot.tasks.a!, status: "archived" } } }); one.write({ tasks: { a: null } });
    one.done("h", { do: "skip" }); one.write({ habits: { h: null } });
    expect(one.points).toBe(total);
  });
  it("un solo «Deshacer» quita la acción, sus puntos, el nivel y el logro", () => {
    const one = app(); for (let index = 0; index < 5; index++) { one.task(`t${index}`); one.finish(`t${index}`); }
    one.task("fin", {}, 1); const before = one.snapshot;
    expect(one.points).toBe(50);
    one.write(mergeChanges(stepDone(one.snapshot.tasks.fin!, "fin-0", null, one.tools()), {})); one.habit("h"); one.done("h");
    expect(levelOf(one.snapshot.rewards).level).toBe(2); expect(got(one.snapshot)).toContain("primer-habito");
    expect(one.undo()).toBe(true); expect(levelOf(one.snapshot.rewards).level).toBe(1); expect(got(one.snapshot)).toEqual(["primer-paso"]);
    one.untick("fin", 0); expect(one.snapshot.rewards).toEqual(before.rewards);
  });
  it("desmarcar quita lo que dio esa marca, también el haber vuelto", () => {
    const one = app(); one.task("t", {}, 2); one.step("t", 0); one.wait(12);
    expect(one.step("t", 1).points).toBe(5 + REWARDS.return); one.untick("t", 1);
    expect(one.points).toBe(5); expect(got(one.snapshot)).toEqual(["primer-paso"]);
  });
});

describe("7. niveles", () => {
  const act = (order: number[]) => { const one = app(); for (let index = 0; index < 9; index++) one.task(`t${index}`, {}, 2); for (const index of order) { one.step(`t${index}`, 0); one.finish(`t${index}`); } return levelOf(one.snapshot.rewards); };
  it("lo mismo da el mismo nivel, en cualquier orden", () => expect(act([0, 1, 2, 3, 4, 5, 6, 7, 8])).toEqual(act([8, 3, 5, 0, 7, 1, 6, 2, 4])));
  it("empiezan donde dice la tabla y el último no tiene barra", () => {
    expect(LEVELS.map(({ from }) => [levelFor(from - 1), levelFor(from)])).toEqual(LEVELS.map((_, index) => [index, index + 1]));
    const reward = { id: "x", rev: "", createdAt: "", example: false, reason: "task" as const, points: 5000, sourceId: null, day: START, amount: null };
    expect(levelOf({ x: reward })).toMatchObject({ level: 8, progress: null });
  });
  it("un nivel alcanzado se queda aunque el umbral suba", () => {
    const one = app(); one.task("t"); one.finish("t");
    const reached = { id: "level:4", rev: "", createdAt: "", example: false, reason: "level" as const, points: 0, sourceId: null, day: START, amount: 4 };
    const kept = { ...one.snapshot, rewards: { ...one.snapshot.rewards, "level:2": { ...reached, id: "level:2" }, "level:3": { ...reached, id: "level:3" }, "level:4": reached } };
    expect(levelOf(kept.rewards)).toMatchObject({ level: 4, progress: 0 });
    one.load(kept); one.task("otra", {}, 1); one.step("otra", 0); one.untick("otra", 0);
    expect(levelOf(one.snapshot.rewards).level).toBe(4);
  });
  it("quien va poco a poco llega al 2 la primera semana y al 4 en más o menos un mes", () => {
    const run = (days: number[], each: (one: ReturnType<typeof app>, index: number) => void, total: number) => { const one = app(); one.habit("h"); one.habit("g"); const reached: Record<number, number> = {}; for (let day = 0; day < total; day++) { if (days.includes(day % 7)) each(one, day); const { level } = levelOf(one.snapshot.rewards); reached[level] ??= day + 1; one.wait(1); } return reached; };
    const modest = run([0, 2, 4], (one, day) => { one.task(`t${day}`, {}, 3); one.begin(`t${day}`); one.step(`t${day}`, 0); if (day % 2) one.finish(`t${day}`); else one.step(`t${day}`, 1); one.done("h", { do: day % 4 ? "partial" : "done" }); }, 120);
    const active = run([0, 1, 2, 3, 4, 5], (one, day) => { for (const name of [`a${day}`, `b${day}`]) { one.task(name, {}, 2); one.begin(name); one.step(name, 0); one.finish(name); } one.done("h"); one.done("g"); }, 120);
    console.log("Días hasta cada nivel. Poco a poco:", modest, "Con más ritmo:", active);
    expect(modest[2]).toBeLessThanOrEqual(7); expect(modest[4]).toBeGreaterThan(14); expect(modest[4]).toBeLessThanOrEqual(35);
    expect(active[8]).toBeGreaterThan(28);
  });
});

describe("8. logros", () => {
  const ways: Record<string, (one: ReturnType<typeof app>) => void> = {
    "primer-paso": (one) => { one.task("t", {}, 1); one.step("t", 0); },
    "romper-barrera": (one) => { one.task("t", {}, 1); one.write(postponeTask(one.snapshot.tasks.t!, instantAt(addDays(START, 1), 6), one.snapshot, one.tools())); one.wait(1); one.step("t", 0); },
    "pequenas-victorias": (one) => { for (let index = 0; index < 5; index++) { one.task(`t${index}`, {}, 5); for (let step = 0; step < 5; step++) one.step(`t${index}`, step); } },
    "primer-habito": (one) => { one.habit("h"); one.done("h", { do: "partial" }); },
    "a-tu-manera": (one) => { one.habit("a"); one.habit("b"); one.routine("r", ["a", "b"]); one.done("a"); one.write(closeRoutine(one.snapshot.routines.r!, START, one.snapshot, one.tools())); },
    "rutina-completa": (one) => { one.habit("a"); one.habit("b"); one.routine("r", ["a", "b"]); one.done("a"); one.done("b"); },
    "ritmo-propio": (one) => { one.habit("h", {}, ruleOf({ kind: "weekly", times: 2 })); for (const gap of [1, 6, 1, 13, 1, 6, 1, 6]) { one.done("h"); one.wait(gap); } },
    "organizar-caos": (one) => { one.event("organized"); },
    "en-marcha": (one) => { one.project("p"); one.task("t", { projectId: "p" }, 1); one.step("t", 0); },
    "paso-a-paso": (one) => { one.project("p"); for (const id of ["a", "b", "c", "d"]) one.task(id, { projectId: "p" }); one.finish("a"); expect(got(one.snapshot)).not.toContain("paso-a-paso"); one.finish("b"); },
    "objetivo-alcanzado": (one) => { one.project("p"); one.task("t", { projectId: "p" }); one.finish("t"); one.close("p"); },
    "volver-a-empezar": (one) => { one.task("t", {}, 2); one.step("t", 0); one.wait(8); one.step("t", 1); },
    "sin-presion": (one) => { one.task("t", {}, 1); one.step("t", 0, "low"); },
    "un-paso-basta": (one) => { one.habit("h", { versions: { min: "a", mid: "b", full: "c" } }); one.done("h", { do: "done", level: "min" }); },
    "adaptarse": (one) => { one.event("adapted"); },
    "primer-descubrimiento": (one) => { one.habit("h"); for (let index = 0; index < 12; index++) { one.done("h"); one.wait(2); } },
    "conocerte-mejor": (one) => { one.write({ memories: { daypart: { id: "daypart", rev: "", createdAt: `${START}T10:00:00Z`, example: false, status: "accepted", source: "pattern", value: "morning" } } }); },
    "mi-propio-ritmo": (one) => { one.habit("h", {}, ruleOf({ kind: "every", every: 1 })); for (let index = 0; index < 12; index++) { one.done("h"); one.wait(3); }
      const rule = ruleOf({ kind: "every", every: 3 }); expect(fitsRhythm(one.snapshot.habits.h!, one.snapshot, rule, dayOf(one.tools().now))).toBe(true); expect(got(one.snapshot)).not.toContain("mi-propio-ritmo");
      one.write(perform({ type: "habit_plan", habitId: "h", rule, measure: null }, one.snapshot, one.tools()).changes); },
    "hola": (one) => { one.event("greeted"); },
    "cambio-de-planes": (one) => { one.event("replanned"); },
  };
  it("hay veinte, y todos tienen su camino", () => expect(Object.keys(ways).sort()).toEqual(ACHIEVEMENTS.map(({ id }) => id).sort()));
  it.each(ACHIEVEMENTS.map(({ id }) => id))("%s se consigue una vez, con su fecha y sin puntos", (id) => {
    const one = app(); ways[id]!(one);
    const reward = one.snapshot.rewards[achievementId(id)];
    expect(reward).toMatchObject({ points: 0, sourceId: id }); expect(reward!.day >= START).toBe(true);
    const day = reward!.day; one.wait(3); one.task("más", {}, 1); one.step("más", 0); expect(one.snapshot.rewards[achievementId(id)]!.day).toBe(day);
  });
  it("las sorpresas no se anuncian y los empezados dicen cuánto llevan", () => {
    const one = app(); one.task("t", {}, 3); one.step("t", 0); one.step("t", 1);
    const views = achievementsOf(one.snapshot, START);
    expect(views.some(({ item }) => item.surprise)).toBe(false);
    expect(views.find(({ item }) => item.id === "pequenas-victorias")!.advance).toEqual({ done: 2, total: 25 });
  });
  it("ninguno habla de días seguidos, de velocidad ni de lo que falta", () => { for (const { name, text } of ACHIEVEMENTS) expect(`${name} ${text}`).not.toMatch(/racha|días seguidos|cada día|rápido|falta/i); });
});

describe("9. lo hecho antes de esta fase", () => {
  it("se cuenta una vez, con sus fechas", () => {
    const one = app(); one.project("p"); one.task("t", { projectId: "p" }, 2); one.begin("t"); one.step("t", 0); one.finish("t"); one.close("p");
    const old = { ...one.snapshot, rewards: {} }, now = new Date(instantAt(addDays(START, 40), 9));
    const past = rewardPast(old, now), after = applyChanges(old, past, { id: "m", at: "", actor: "user", summary: "", why: "" }).snapshot;
    expect(pointsOf(after.rewards)).toBe(5 + 10 + 25); expect(after.rewards["task:t"]!.day).toBe(START); expect(after.rewards["start:t"]).toBeUndefined();
    expect(got(after)).toEqual(expect.arrayContaining(["primer-paso", "en-marcha", "objetivo-alcanzado"])); expect(after.rewards[achievementId("primer-paso")]!.day).toBe(dayOf(now));
    expect(rewardPast(after, now)).toEqual({});
  });
  it("los hábitos que venían de una tarea repetida siguen sin dar puntos", () => {
    const one = app(); one.task("Regar", { repeat: { kind: "every", days: [], every: 1, monthDay: 1 } }); one.finish("Regar"); const total = one.points;
    const open = Object.values(one.snapshot.tasks).find((task) => task.status === "todo")!;
    one.write(perform({ type: "habit", name: "Regar", rule: ruleOf({ kind: "every", every: 1 }), measure: null, taskId: open.id }, one.snapshot, one.tools()).changes);
    expect(one.points).toBe(total);
  });
});

describe("10. el ajolote", () => {
  it("su estado sale solo de lo que acaba de pasar y de la hora", () => {
    expect(moodOf.length).toBe(2);
    const moments: Moment[] = ["nothing", "greeted", "touched", "step", "habit", "playing", "writing", "empty", "starting", "partial", "skipped", "rescue", "returned", "task", "routine", "project", "level", "achievement"];
    expect(new Set([...moments.map((moment) => moodOf(moment, 12)), moodOf("nothing", 2)])).toEqual(new Set(MOODS));
    expect(moodOf("nothing", 12)).toBe("calm"); expect(moodOf("returned", 12)).toBe("with_you");
  });
  it("no se repite, y no habla de ausencias, puntos ni de lo que falta", () => {
    for (const [group, lines] of Object.entries(VOICE)) { expect(lines.length).toBeGreaterThanOrEqual(4); for (const line of lines) { expect(line).not.toMatch(/punto|nivel|falta|días|tiempo sin|echad|triste|hambre|contento|contenta|deberías/i); for (let pick = 0; pick <= 1; pick += 0.1) expect(lineOf(group as Voice, line, pick)).not.toBe(line); } }
  });
  it("tras un mensaje grave no celebra nada durante unas horas", () => {
    const message = (id: string, source: Message["source"], createdAt: string) => ({ id, rev: "", createdAt, example: false, role: "assistant", text: "", source, itemIds: [], changeId: null, block: null, queue: [], suggestions: [], taskId: null }) as Message;
    const messages = { a: message("a", "safety", "2026-03-02T10:00:00Z") };
    expect(isSensitive({ messages }, new Date("2026-03-02T12:00:00Z"))).toBe(true); expect(isSensitive({ messages }, new Date("2026-03-03T12:00:00Z"))).toBe(false);
    expect(isSensitive({ messages: { ...messages, b: message("b", "demo", "2026-03-02T10:05:00Z") } }, new Date("2026-03-02T12:00:00Z"))).toBe(false);
  });
});

describe("12 y 13. el cuarto", () => {
  it("viene con lo primero de cada sitio y guarda solo lo elegido", () => {
    expect(ITEMS).toHaveLength(28); expect(new Set(ITEMS.map(({ id }) => id)).size).toBe(28);
    expect(PLACES.every((place) => itemOf(roomItems(undefined)[place]!)!.from && "level" in itemOf(roomItems(undefined)[place]!)!.from)).toBe(true);
    expect(roomItems({ items: { toy: null, wall: null, rug: "alfombra-rayas", plant: "pelota" } })).toMatchObject({ toy: null, wall: "pared-crema", rug: "alfombra-rayas", plant: "helecho" });
  });
  it("todo se puede conseguir y dice cómo", () => {
    for (const item of ITEMS) { if ("level" in item.from) expect(LEVELS[item.from.level - 1]).toBeDefined(); else expect(ACHIEVEMENTS.some(({ id }) => id === (item.from as { achievement: string }).achievement)).toBe(true); expect(howItArrives(item)).not.toMatch(/undefined/); }
    const one = app(); expect(ITEMS.filter((item) => isAvailable(item, one.snapshot.rewards, true))).toHaveLength(8); expect(ITEMS.filter((item) => isAvailable(item, one.snapshot.rewards, false))).toHaveLength(28);
    for (let index = 0; index < 6; index++) { one.task(`t${index}`); one.finish(`t${index}`); }
    expect(newItems(undefined, one.snapshot.rewards, true).map(({ id }) => id)).toEqual(["alfombra-rayas", "planta-colgante"]);
  });
  it("un cuarto de antes del cojín se abre con lo que tenía, y cada cosa llega como llegaba", () => {
    const old = { wall: "pared-noche", bed: "cama-hoja", rug: null, plant: "nenufar", object: "tarro", toy: "cometa", light: "guirnalda" } as const;
    expect(roomItems({ items: old })).toEqual({ ...old, cushion: "cojin-redondo" });
    expect(Object.fromEntries(ITEMS.filter(({ place }) => place !== "cushion").map(({ id, from }) => [id, "level" in from ? from.level : from.achievement]))).toEqual({
      "pared-crema": 1, "pared-azul": 3, "pared-lago": 5, "pared-noche": 7, "cama-cojin": 1, "cama-nido": 4, "cama-hoja": 8, "alfombra-redonda": 1, "alfombra-rayas": 2, "alfombra-musgo": 6, helecho: 1, "planta-colgante": 2, cactus: 6, nenufar: "volver-a-empezar",
      concha: 1, libros: 5, lamina: 8, tarro: "mi-propio-ritmo", pelota: 1, aro: 4, barco: "objetivo-alcanzado", cometa: "adaptarse", "luz-dia": 1, farolillo: 3, guirnalda: 7 });
  });
  it("se cuenta en una frase", () => expect(roomText({ ...roomItems(undefined), bed: "cama-nido" }, "asleep")).toMatch(/^Tu ajolote duerme en su cama nido, junto a un cojín redondo, un helecho/));
});

describe("datos", () => {
  it("los totales por día, origen, categoría y proyecto cuadran", () => {
    const one = app(); one.project("p"); one.task("t", { projectId: "p" }, 2); one.step("t", 0); one.wait(1); one.finish("t"); one.habit("h"); one.done("h");
    const sum = (by: Parameters<typeof tally>[1]) => [...tally(one.snapshot.rewards, by).values()].reduce((total, value) => total + value, 0);
    expect([sum("day"), sum("reason"), sum("category"), sum("projectId")]).toEqual([25, 25, 25, 25]);
    expect(tally(one.snapshot.rewards, "projectId").get("p")).toBe(15); expect(tally(one.snapshot.rewards, "day", addDays(START, 1)).get(START)).toBeUndefined();
  });
  it("21. la copia conserva premios y cuarto, y las de versiones anteriores se leen", () => {
    const one = app(); one.task("t", {}, 1); one.step("t", 0); one.finish("t"); one.write({ room: { room: { id: "room", rev: "", createdAt: `${START}T10:00:00Z`, example: false, items: { toy: null, rug: "alfombra-rayas" }, seen: ["alfombra-rayas"] } }, preferences: { me: { ...DEFAULT_PREFERENCES, pastCounted: true } } });
    expect(readCopy(writeCopy(one.snapshot, new Date()))).toEqual(one.snapshot);
    for (const version of [3, 4]) { const file = JSON.parse(writeCopy(one.snapshot, new Date())); file.version = version; delete file.data.room; delete file.data.rewards; expect(readCopy(JSON.stringify(file))!.tasks.t).toEqual(one.snapshot.tasks.t); }
  });
  it("22. treinta mil premios no se notan al marcar", () => {
    const one = app(); one.task("t", {}, 6);
    const rewards = Object.fromEntries(Array.from({ length: 30_000 }, (_, index) => [`habit:x${index}`, { id: `habit:x${index}`, rev: "", createdAt: `${START}T10:00:00Z`, example: false, reason: "habit" as const, points: 10, sourceId: "x", day: START, amount: null }]));
    one.load({ ...one.snapshot, rewards }); one.step("t", 0);
    const start = performance.now(); for (let index = 1; index < 6; index++) one.step("t", index);
    expect((performance.now() - start) / 5).toBeLessThan(150);
  });
});
