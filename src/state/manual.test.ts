import "fake-indexeddb/auto";
import { beforeAll, expect, it, vi } from "vitest";
import { readCopy, SCHEMAS, writeCopy } from "@/data/backup";
import { checkIntegrity } from "@/domain/integrity";
import type { Snapshot } from "@/domain/types";

/** The state of the app without its screens: what a person enters by hand goes through here. */
const memory = () => { const map = new Map<string, string>(); return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value), removeItem: (key: string) => void map.delete(key), clear: () => map.clear() }; };
let useApp: typeof import("./app-store").useApp;
beforeAll(async () => {
  vi.stubGlobal("sessionStorage", memory()); vi.stubGlobal("localStorage", memory());
  vi.stubGlobal("window", {}); vi.stubGlobal("document", { addEventListener() {}, documentElement: {} }); vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("fetch", async () => Response.json({ mode: "demo" }));
  ({ useApp } = await import("./app-store"));
  await useApp.getState().start();
  useApp.getState().deleteExamples();
});
const app = () => useApp.getState();
const wrong = (snapshot: Snapshot) => (Object.keys(SCHEMAS) as (keyof typeof SCHEMAS)[]).flatMap((name) => Object.values(snapshot[name]).flatMap((record) => SCHEMAS[name].safeParse(record).error?.issues.map((issue) => `${name}.${issue.path.join(".")}: ${issue.message}`) ?? []));
const settled = () => new Promise((done) => setTimeout(done, 60));
const TEXTS = ["", "   ", "a".repeat(20_000), "<img src=x onerror=alert(1)>", "\u0000", "__proto__"], DAYS = ["2027-13-40", "mañana", "", "0001-01-01", "2030-01-10"], TIMES = ["99:99", "", "10:00", null];

it("los mismos valores absurdos, a mano, tampoco guardan nada inválido", async () => {
  const project = app().addProject("Casa")!, task = app().addTask({ title: "Llamar al banco" })!, habit = app().addHabit({ name: "Leer", rule: { kind: "every", days: [], every: 1, times: 1, min: 1, max: 1 } })!, routine = app().addRoutine({ name: "Mañana" })!;
  for (const text of TEXTS) {
    app().addTask({ title: text }); app().addProject(text); app().addHabit({ name: text, rule: { kind: "every", days: [], every: 1, times: 1, min: 1, max: 1 } }); app().addRoutine({ name: text }); app().rename(task, text);
    app().addRoutineStep(routine, { name: text }); app().editProject(project, {}, "");
  }
  for (const day of DAYS) for (const start of TIMES) {
    app().addTask({ title: "Con fecha", deadline: day, plan: { day, start } }); app().schedule(task, { day, start, minutes: 30 }); app().reserveHabit(habit, { day, start, minutes: 30 });
    app().postponeUntil(task, day); app().pauseHabit(habit, day); app().resumeHabit(habit); app().logHabit(habit, { do: "done" }, day);
  }
  for (const minutes of [0, -5, Number.NaN, 1e12]) app().schedule(task, { day: "2030-01-10", start: "10:00", minutes });
  app().addDependency(task, task); app().addDependency(task, "no"); app().addDependency("no", task);
  for (const every of [0, -1, 1e9, Number.NaN]) app().addHabit({ name: `Raro ${every}`, rule: { kind: "every", days: [], every, times: every, min: every, max: every } });
  await settled();
  expect(wrong(app().snapshot)).toEqual([]);
  expect(checkIntegrity(app().snapshot)).toEqual([]);
  expect(readCopy(writeCopy(app().snapshot, new Date()))).not.toBeNull();
  expect(Object.values(app().snapshot.tasks).every((item) => item.title.length <= 300)).toBe(true);
});
it("repetir el gesto no lo cuenta dos veces", async () => {
  const id = app().addTask({ title: "Regar" })!, before = Object.keys(app().snapshot.events).length;
  app().finish(id); app().finish(id);
  await settled();
  expect(Object.values(app().snapshot.rewards).filter((reward) => reward.sourceId === id)).toHaveLength(1);
  expect(Object.keys(app().snapshot.events).length - before).toBe(1);
  const change = app().log[0]!.id;
  app().undo(change); app().undo(change);
  await settled();
  expect(app().snapshot.tasks[id]!.completedAt).toBeNull();
  expect(Object.values(app().snapshot.rewards).filter((reward) => reward.sourceId === id)).toHaveLength(0);
  app().finish(id); await settled();
  expect(Object.values(app().snapshot.rewards).filter((reward) => reward.sourceId === id)).toHaveLength(1);
});
