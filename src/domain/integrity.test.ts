import { describe, expect, it } from "vitest";
import { readCopy, writeCopy } from "@/data/backup";
import { buildBlock, buildProject, buildTask, closeProject, eventFor, finishTask, planTask, postponeTask, skipOccurrence, stepDone, type Tools } from "./actions";
import { applyChanges, overlay, undoChange, type ChangeEntry, type Changes } from "./changes";
import { addDays, dayOf } from "./dates";
import { buildHabit, buildRoutine, changeRoutineHabits, closeRoutine, recordHabit } from "./habit-actions";
import { ruleOf } from "./habits";
import { checkIntegrity, readable, repairs } from "./integrity";
import { mergeRecords } from "./merge";
import { withRelations } from "./relations";
import { settleRewards } from "./rewards";
import { COLLECTIONS, emptySnapshot, type Snapshot, type Task } from "./types";

/** Always the same numbers for the same seed, so a failure can be repeated. */
function dice(seed: number) {
  const next = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  return { next, below: (n: number) => Math.floor(next() * n), pick: <T>(list: T[]): T | undefined => list[Math.floor(next() * list.length)] };
}
/** Someone who touches everything in any order. Each step goes through the same door as in the app. */
function live(seed: number, steps: number, seen: (before: Snapshot, after: Snapshot, entry: ChangeEntry, move: string) => void) {
  const { next, below, pick } = dice(seed);
  let snapshot = emptySnapshot(), count = 0, clock = Date.parse("2026-03-02T09:00:00Z");
  const log: ChangeEntry[] = [];
  const tools = (): Tools => ({ id: () => `s${seed}-${++count}`, now: new Date(clock), energy: pick(["low", "medium", "high"] as const as ("low" | "medium" | "high")[])! });
  const all = <K extends keyof Snapshot>(name: K) => Object.values(snapshot[name]) as unknown as Snapshot[K][string][];
  const today = () => dayOf(new Date(clock));
  const moves: Record<string, () => Changes | null | undefined> = {
    task() { const made = buildTask(`Tarea ${count}`, "Trabajo", { projectId: next() < 0.4 ? pick(all("projects"))?.id ?? null : null, microactions: Array.from({ length: below(4) }, (_, index) => ({ id: `m${seed}-${count}-${index}`, title: "Paso", minutes: 5, doneAt: null })), repeat: next() < 0.2 ? { kind: "every", days: [], every: 2, monthDay: 1 } : null }, tools()); return { tasks: { [made.id]: made } }; },
    project() { const made = buildProject(`Proyecto ${count}`, {}, snapshot, tools()); return { projects: { [made.id]: made } }; },
    habit() { const made = buildHabit(`Hábito ${count}`, ruleOf({ kind: "every", every: 1 + below(3) }), {}, snapshot, tools()); return { habits: { [made.id]: made } }; },
    routine() { const made = buildRoutine(`Rutina ${count}`, { habitIds: all("habits").filter(() => next() < 0.5).map(({ id }) => id) }, tools()); return { routines: { [made.id]: made } }; },
    waits() { const a = pick(all("tasks")), b = pick(all("tasks")); return a && b && { tasks: { [a.id]: { ...a, dependsOn: [...a.dependsOn, { taskId: b.id, confirmed: true }] } } }; },
    plan() { const a = pick(all("tasks")); return a && planTask(a, addDays(today(), below(5)), next() < 0.5 ? "10:00" : null, 30, snapshot, tools()); },
    start() { const a = pick(all("tasks").filter((task) => task.status === "todo")); return a && { tasks: { [a.id]: { ...a, status: "doing" } }, events: eventFor("started", a, tools()) }; },
    step() { const a = pick(all("tasks").filter((task) => task.microactions.some((step) => !step.doneAt) && !task.completedAt)); return a && stepDone(a, a.microactions.find((step) => !step.doneAt)!.id, 5, tools()); },
    finish() { const a = pick(all("tasks").filter((task) => !task.completedAt && task.status !== "archived")); return a && finishTask(a, snapshot, tools()); },
    reopen() { const a = pick(all("tasks").filter((task) => task.status === "done")); return a && { tasks: { [a.id]: { ...a, status: "todo", completedAt: null } } }; },
    postpone() { const a = pick(all("tasks").filter((task) => !task.completedAt)); return a && postponeTask(a, new Date(clock + 864e5).toISOString(), snapshot, tools()); },
    skip() { const a = pick(all("tasks").filter((task) => task.repeat && !task.completedAt && all("blocks").some((block) => block.taskId === task.id))); return a && skipOccurrence(a, snapshot, tools()); },
    close() { const a = pick(all("projects")); return a && closeProject(a, pick(["done", "archived", "paused"] as ("done" | "archived" | "paused")[])!, pick(["keep", "release", "archive"] as ("keep" | "release" | "archive")[])!, snapshot, tools().now.toISOString()); },
    log() { const a = pick(all("habits")); return a && recordHabit(a, today(), pick([{ do: "done" }, { do: "skip" }, { do: "clear" }] as Parameters<typeof recordHabit>[2][])!, snapshot, tools()); },
    closeRoutine() { const a = pick(all("routines")); return a && closeRoutine(a, today(), snapshot, tools()); },
    editRoutine() { const a = pick(all("routines")); return a && changeRoutineHabits(a, all("habits").filter(() => next() < 0.5).map(({ id }) => id), snapshot, tools()); },
    reserve() { const a = pick(all("habits")); if (!a) return null; const made = { ...buildBlock("", today(), "12:00", 15, tools()), taskId: null, habitId: a.id }; return { blocks: { [made.id]: made } }; },
    remove() { const name = pick(["tasks", "projects", "habits", "routines"] as ("tasks" | "projects" | "habits" | "routines")[])!, a = pick(all(name) as { id: string }[]); return a && { [name]: { [a.id]: null } }; },
    undo() { const entry = pick(log.slice(-6)); if (!entry) return null; const result = undoChange(snapshot, entry); if (result) { snapshot = result.snapshot; log[log.indexOf(entry)] = result.entry; } return null; },
  };
  for (let turn = 0; turn < steps; turn++) {
    clock += 1 + below(12 * 36e5);
    const move = pick(Object.keys(moves))!, changes = moves[move]!(), before = snapshot;
    if (!changes) continue;
    const result = applyChanges(snapshot, withRelations(snapshot, changes), { id: `c${seed}-${turn}`, at: new Date(clock).toISOString(), actor: "user", summary: "", why: "" });
    snapshot = result.snapshot; log.push(result.entry);
    seen(before, snapshot, result.entry, move);
  }
  return snapshot;
}

describe("los datos siempre encajan", () => {
  it("500 vidas al azar terminan sin nada suelto, y su copia se puede recuperar", () => {
    for (let seed = 1; seed <= 500; seed++) {
      const end = live(seed, 40, () => {});
      expect(checkIntegrity(end), `semilla ${seed}`).toEqual([]);
      expect(readCopy(writeCopy(end, new Date("2026-03-20T10:00:00Z"))), `copia de la semilla ${seed}`).toEqual(end);
    }
  }, 60_000);
  it("mirar solo lo que ha cambiado da los mismos premios que mirarlo todo", () => {
    for (let seed = 2001; seed <= 2300; seed++) live(seed, 40, (before, after, entry, move) => {
      const changes = Object.fromEntries(Object.entries(entry.before).filter(([name]) => name !== "rewards").map(([name, records]) => [name, Object.fromEntries(Object.keys(records!).map((id) => [id, (after as never as Record<string, Record<string, unknown>>)[name]![id] ?? null]))]));
      expect(settleRewards(before, changes), `semilla ${seed}, ${move}`).toEqual(settleRewards(before, changes, "", true));
    });
  }, 60_000);
  it("miles de registros con otra clave se ponen bien, sin perder ninguno y sin hacer esperar", () => {
    const tools: Tools = { id: () => "h", now: new Date("2026-03-02T10:00:00Z"), energy: "medium" }, snapshot = emptySnapshot();
    snapshot.habits.h = { ...buildHabit("Leer", ruleOf({ kind: "every", every: 1 }), {}, snapshot, tools), id: "h" };
    for (let index = 0; index < 8000; index++) { const day = addDays("2026-03-01", -index), id = `h:${day}`; snapshot.habitLogs[id] = { id, rev: "", createdAt: `${day}T10:00:00.000Z`, example: false, habitId: "h", day, state: "done", entries: [], target: null }; }
    const start = performance.now(), after = overlay(snapshot, repairs(snapshot));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(Object.values(after.habitLogs).map((log) => log.day).sort()).toEqual(Object.values(snapshot.habitLogs).map((log) => log.day).sort());
    expect(checkIntegrity(after)).toEqual([]);
  });
  it("deshacer lo último deja todo exactamente como estaba", () => {
    for (let seed = 1001; seed <= 1120; seed++) live(seed, 40, (before, after, entry, move) => {
      const back = undoChange(after, entry);
      expect(back, `semilla ${seed}, ${move}`).not.toBeNull();
      for (const name of COLLECTIONS) expect(back!.snapshot[name], `semilla ${seed}, ${move}, ${name}`).toEqual(before[name]);
    });
  }, 60_000);
  it("lo que está suelto se arregla sin tocar lo escrito", () => {
    const tools: Tools = { id: () => "x", now: new Date("2026-03-02T10:00:00Z"), energy: "medium" };
    const task = (id: string, over: Partial<Task>): Task => ({ ...buildTask(`Tarea ${id}`, "Trabajo", over, tools), id });
    const habit = { ...buildHabit("Leer", ruleOf({ kind: "every", every: 1 }), {}, emptySnapshot(), tools), id: "h" };
    const broken: Snapshot = { ...emptySnapshot(),
      tasks: { a: task("a", { projectId: "no", dependsOn: [{ taskId: "b", confirmed: true }, { taskId: "no", confirmed: true }] }), b: task("b", { dependsOn: [{ taskId: "a", confirmed: true }] }), c: task("c", { status: "done" }), d: task("d", { completedAt: "2026-03-01T10:00:00Z" }) },
      blocks: { k: { ...buildBlock("no", "2026-03-02", null, 5, tools), id: "k" } }, habits: { h: habit },
      routines: { r: { ...buildRoutine("Mañana", { habitIds: ["h", "no"] }, tools), id: "r" } },
      habitLogs: { "no@2026-03-02": { id: "no@2026-03-02", rev: "", createdAt: "", example: false, habitId: "no", day: "2026-03-02", state: "done", entries: [], target: null } } };
    expect(new Set(checkIntegrity(broken).map(({ rule }) => rule))).toEqual(new Set(["project", "waits", "loop", "finished", "block", "routine", "record"]));
    const fixed = applyChanges(broken, repairs(broken), { id: "arreglo", at: "", actor: "assistant", summary: "", why: "" }).snapshot;
    expect(checkIntegrity(fixed)).toEqual([]);
    expect(Object.values(fixed.tasks).map(({ title }) => title)).toEqual(Object.values(broken.tasks).map(({ title }) => title));
    expect(fixed.routines.r!.habitIds).toEqual(["h"]);
    expect(Object.keys(fixed.rewards)).toEqual([]);
  });
  it("un registro sin lo imprescindible no se abre", () => {
    expect(readable("tasks", { id: "a", title: 7 })).toBe(false);
    expect(readable("tasks", null)).toBe(false);
    expect(readable("habits", { id: "a", name: "Leer", createdAt: "", startDay: "", plans: [], pauses: [] })).toBe(false);
  });
});

describe("dos pestañas", () => {
  const base = { id: "t", rev: "1", createdAt: "", example: false, title: "Regar", tags: ["casa"], notes: "", steps: [{ id: "a", doneAt: null }, { id: "b", doneAt: null }] };
  const merge = (mine: object, theirs: object) => mergeRecords(base as typeof base, { ...base, ...mine, rev: "3" }, { ...base, ...theirs, rev: "2" });
  it("junta lo que cambió cada una", () => {
    expect(merge({ title: "Regar el ficus" }, { notes: "poca agua" })).toMatchObject({ title: "Regar el ficus", notes: "poca agua", rev: "3" });
    expect(merge({ steps: [{ id: "a", doneAt: "hoy" }, { id: "b", doneAt: null }] }, { steps: [{ id: "a", doneAt: null }, { id: "b", doneAt: "ayer" }] }).steps).toEqual([{ id: "a", doneAt: "hoy" }, { id: "b", doneAt: "ayer" }]);
    expect(merge({ tags: ["casa", "verde"] }, { tags: ["casa", "lunes"] }).tags).toEqual(["casa", "verde", "lunes"]);
    expect(merge({ tags: [] }, { tags: ["casa", "lunes"] }).tags).toEqual(["lunes"]);
  });
  it("si las dos cambian lo mismo, queda lo último", () => expect(merge({ title: "Mío" }, { title: "Suyo" }).title).toBe("Mío"));
});
