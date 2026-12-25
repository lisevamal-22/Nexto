import { describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES } from "./preferences";
import { organizeLocally } from "@/ai/local-parser";
import { readCopy, writeCopy } from "@/data/backup";
import { exampleData } from "@/data/example-data";
import { base, buildBlock, buildProject, buildTask, closeProject, finishTask, perform, permissionOf, planTask, postponeTask, problemWith, skipOccurrence, stepDone, versionOf, type Tools } from "./actions";
import { entriesBetween, followingDay, freeGaps, loadOf, monthDays, nextAppointment, nextOccurrence, overlapping, weekDays } from "./calendar";
import { applyChanges, canUndo, overlay, undoChange, type Changes } from "./changes";
import { addDays, addMonths, instantAt, timeOf } from "./dates";
import { datePassed, rankTasks } from "./next-move";
import { allStepsDone, projectProgress, taskProgress } from "./progress";
import { withRelations, wouldLoop } from "./relations";
import { insertStep, smallerStep } from "./steps";
import { emptySnapshot, type Action, type Microaction, type Repeat, type ScheduledBlock, type Snapshot, type Task } from "./types";

const TODAY = "2026-12-24"; // jueves
let count = 0;
const at = (iso: string): Tools => ({ id: () => `n${count++}`, now: new Date(iso), energy: "medium" });
const tools = at(`${TODAY}T09:00:00Z`);
const step = (id: string, done = false, over: Partial<Microaction> = {}): Microaction => ({ id, title: id, minutes: 10, doneAt: done ? "2026-12-24T08:00:00Z" : null, ...over });
const task = (id: string, over: Partial<Task> = {}) => buildTask(id, "Personal", { id, microactions: [], ...over }, tools);
const block = (taskId: string, day: string, start: string | null = null, minutes = 60): ScheduledBlock => ({ ...buildBlock(taskId, day, start, minutes, tools), id: `b-${taskId}` });
const world = (tasks: Task[], blocks: ScheduledBlock[] = [], more: Partial<Snapshot> = {}): Snapshot => ({ ...emptySnapshot(), tasks: Object.fromEntries(tasks.map((item) => [item.id, item])), blocks: Object.fromEntries(blocks.map((item) => [item.id, item])), ...more });
const apply = (snapshot: Snapshot, changes: Changes, id = `c${count++}`) => applyChanges(snapshot, withRelations(snapshot, changes), { id, at: "", actor: "user", summary: "", why: "" });
const rank = (snapshot: Snapshot, now = tools.now, includeLater = false) => rankTasks({ ...snapshot, events: [], energy: "medium", now, includeLater }).map((item) => item.task.id);

describe("progreso", () => {
  const five = [step("a", true), step("b", true), step("c", true), step("d"), step("e")];
  it("tres de cinco son un 60 %", () => expect(taskProgress(task("t", { microactions: five }))).toEqual({ done: 3, total: 5, percent: 60 }));
  it("a medias cuenta medio", () => expect(taskProgress(task("t", { microactions: [step("a", true), step("b", false, { half: true })] }))?.percent).toBe(75));
  it("con menos de dos pasos, o con versiones, no hay porcentaje", () => {
    expect(taskProgress(task("t", { microactions: [step("a", true)] }))).toBeNull();
    expect(taskProgress(task("t", { microactions: [step("a", true, { level: "min" }), step("b", false, { level: "full" })] }))).toBeNull();
  });
  it("hacer más pequeño un paso nunca lo baja, ni al terminar el trozo", () => {
    let current = task("Limpiar la cocina", { microactions: five.map((item) => ({ ...item, minutes: 30 })) });
    let last = 60;
    for (let small = smallerStep(current); small; small = smallerStep(current)) {
      const id = `s${count++}`;
      current = insertStep(current, small, id);
      expect(taskProgress(current)!.percent).toBeGreaterThanOrEqual(last);
      expect(taskProgress(current)!.total).toBe(5);
      if (count % 2) current = stepDone(current, id, null, tools).tasks![current.id]!;
      last = taskProgress(current)!.percent;
    }
    current = stepDone(current, "d", null, tools).tasks![current.id]!;
    expect(taskProgress(current)!.percent).toBe(80);
  });
  it("pide cerrar solo cuando están todos", () => {
    expect(allStepsDone(task("t", { microactions: [step("a", true), step("b", true)] }))).toBe(true);
    expect(allStepsDone(task("t", { microactions: five }))).toBe(false);
  });
  it("el proyecto pesa cada tarea por su tiempo, entre 5 y 240 minutos", () => {
    expect(projectProgress([])).toBeNull();
    expect(projectProgress([task("x", { status: "archived" })])).toBeNull();
    expect(projectProgress([task("a", { status: "done", estimateMin: 60 }), task("b", { estimateMin: 60, microactions: [step("1", true), step("2")] })])).toEqual({ done: 1, total: 2, percent: 75 });
    expect(projectProgress([task("a", { status: "done", estimateMin: 240 }), task("b", { estimateMin: 4000 })])!.percent).toBe(50);
    expect(projectProgress([task("a", { microactions: [step("1", true, { level: "min" }), step("2", false, { level: "mid" })] })])!.percent).toBe(33);
  });
});

describe("una sola cadena", () => {
  it("terminar cambia tarea, siguiente vez, calendario y registro, y un deshacer lo devuelve todo", () => {
    const start = world([task("t", { repeat: { kind: "weekdays", days: [4], every: 1, monthDay: 1 } })], [block("t", TODAY, "10:00")]);
    const done = apply(start, finishTask(start.tasks.t!, start, tools, 12));
    expect(done.snapshot.tasks.t).toMatchObject({ status: "done", repeat: null });
    const next = Object.values(done.snapshot.tasks).find((item) => item.id !== "t")!;
    expect(Object.values(done.snapshot.blocks).find((item) => item.taskId === next.id)).toMatchObject({ day: "2026-12-31", start: "10:00" });
    expect(Object.values(done.snapshot.events)).toHaveLength(1);
    expect(undoChange(done.snapshot, done.entry)!.snapshot).toEqual(start);
  });
  it("planear no toca la fecha límite ni la de creación", () => {
    const start = world([task("t", { deadline: "2026-12-30", deadlineConfirmed: true })], [block("t", TODAY)]);
    const moved = overlay(start, planTask(start.tasks.t!, "2026-12-26", "11:00", null, start, tools));
    expect(moved.tasks.t).toEqual(start.tasks.t);
    expect(moved.blocks["b-t"]).toMatchObject({ day: "2026-12-26", start: "11:00", minutes: 60 });
  });
  it("lo pospuesto se conserva y vuelve en su día", () => {
    const start = world([task("t")]);
    const later = overlay(start, postponeTask(start.tasks.t!, instantAt("2026-12-28", 6), start, tools));
    expect(rank(later)).toEqual([]);
    expect(rank(later, new Date("2026-12-28T09:00:00Z"))).toEqual(["t"]);
    expect(rank(overlay(later, planTask(later.tasks.t!, TODAY, null, null, later, tools)))).toEqual(["t"]);
  });
  it("no se puede deshacer una creación si algo más ya la usa", () => {
    const one = apply(emptySnapshot(), { tasks: { t: task("t") } });
    const two = apply(one.snapshot, { blocks: { b: { ...block("t", TODAY), id: "b" } } });
    expect(canUndo(two.snapshot, one.entry)).toBe(false);
  });
});

describe("cuando pasa una fecha", () => {
  it("nada se mueve solo y la tarea vuelve a estar disponible", () => {
    const snapshot = world([task("t", { deadline: "2026-12-12", deadlineConfirmed: true }), task("p")], [block("p", "2026-12-20", "10:00")]);
    const before = structuredClone(snapshot);
    expect(rank(snapshot).sort()).toEqual(["p", "t"]);
    expect(entriesBetween(snapshot, "2026-12-01", TODAY, TODAY).map((entry) => entry.day)).toEqual(["2026-12-12", "2026-12-20"]);
    expect(datePassed(snapshot.tasks, tools.now).map((item) => item.id)).toEqual(["t"]);
    expect(snapshot).toEqual(before);
  });
});

describe("siguiente paso con calendario", () => {
  it("no propone citas, bloqueadas, de proyectos en pausa ni planeadas para otro día", () => {
    const paused = buildProject("Web", { id: "p", status: "paused" }, emptySnapshot(), tools);
    const snapshot = world([task("ok"), task("cita", { appointment: true }), task("espera", { dependsOn: [{ taskId: "ok", confirmed: true }] }), task("duda", { dependsOn: [{ taskId: "ok", confirmed: false }] }), task("web", { projectId: "p" }), task("luego")], [block("cita", TODAY, "17:00"), block("luego", "2026-12-26")], { projects: { p: paused } });
    expect(rank(snapshot).sort()).toEqual(["duda", "ok"]);
    expect(rank(snapshot, tools.now, true)).toContain("luego");
    const back = overlay(snapshot, { projects: { p: { ...paused, status: "active" } } });
    expect(rank(back)).toContain("web");
    expect(back.tasks).toEqual(snapshot.tasks);
  });
  it("lo planeado para ahora va primero, y no propone lo que no cabe antes de una cita", () => {
    const planned = world([task("a", { createdAt: "2026-12-01" }), task("b")], [block("b", TODAY, "10:00")]);
    expect(rank(planned)[0]).toBe("b"); // son las 10:00 en Madrid
    const tight = world([task("largo", { estimateMin: 90, priority: 3, prioritySource: "user" }), task("corto", { estimateMin: 10 }), task("cita", { appointment: true })], [block("cita", TODAY, "10:30")]);
    expect(nextAppointment(tight, tools.now)).toMatchObject({ title: "cita", inMinutes: 30 });
    expect(rank(tight)[0]).toBe("corto");
  });
  it("una prioridad sugerida pesa menos que una elegida", () => {
    const [chosen, hinted] = (["user", "assistant"] as const).map((prioritySource) => rankTasks({ ...world([task("t", { priority: 3, prioritySource })]), events: [], energy: "medium", now: tools.now })[0]!.score);
    expect(chosen!).toBeGreaterThan(hinted!);
  });
});

describe("dependencias", () => {
  const tasks = world([task("a", { dependsOn: [{ taskId: "b", confirmed: true }] }), task("b", { dependsOn: [{ taskId: "c", confirmed: true }] }), task("c")]);
  it("no hay círculos, ni directos ni largos", () => {
    expect(wouldLoop(tasks.tasks, "a", "a")).toBe(true);
    expect(wouldLoop(tasks.tasks, "b", "a")).toBe(true);
    expect(wouldLoop(tasks.tasks, "c", "a")).toBe(true);
    expect(wouldLoop(tasks.tasks, "a", "c")).toBe(false);
    expect(problemWith({ type: "depend", taskId: "c", onId: "a" }, tasks, tools.now)).toBeTruthy();
    expect(withRelations(tasks, { tasks: { c: { ...tasks.tasks.c!, dependsOn: [{ taskId: "a", confirmed: true }] } } }).tasks!.c!.dependsOn).toEqual([]);
  });
  it("al terminar o archivar la primera, la otra queda libre", () => {
    for (const status of ["done", "archived"] as const) expect(rank(overlay(tasks, { tasks: { c: { ...tasks.tasks.c!, status } } }))).toContain("b");
  });
  it("nada apunta a algo que ya no existe", () => {
    const project = buildProject("P", { id: "p" }, emptySnapshot(), tools);
    const start = world([task("a", { projectId: "p", dependsOn: [{ taskId: "b", confirmed: true }] }), task("b")], [block("b", TODAY)], { projects: { p: project } });
    const { snapshot } = apply(start, { tasks: { b: null }, projects: { p: null } });
    expect(snapshot.tasks.a).toMatchObject({ projectId: null, dependsOn: [] });
    expect(snapshot.blocks).toEqual({});
  });
});

describe("repetición", () => {
  const every: Repeat = { kind: "every", days: [], every: 2, monthDay: 1 }, monthly: Repeat = { kind: "monthly", days: [], every: 1, monthDay: 31 }, week: Repeat = { kind: "weekdays", days: [1, 4], every: 1, monthDay: 1 };
  it("cada dos días cuenta desde que se hace de verdad", () => {
    expect(followingDay(every, "2026-12-23", TODAY)).toBe("2026-12-26");
    const start = world([task("t", { repeat: every })], [block("t", "2026-12-23")]);
    const after = overlay(start, finishTask(start.tasks.t!, start, tools));
    expect(Object.values(after.blocks).find((item) => item.taskId !== "t")!.day).toBe("2026-12-26");
  });
  it("dos semanas sin hacerla dejan una sola", () => {
    for (const repeat of [every, week]) {
      const snapshot = world([task("t", { repeat })], [block("t", "2026-12-10")]);
      const past = entriesBetween(snapshot, "2026-12-01", TODAY, TODAY);
      expect(past.map((entry) => [entry.kind, entry.day])).toEqual([["plan", TODAY]]);
    }
  });
  it("mensual: el último día si el mes es más corto", () => {
    expect(nextOccurrence(monthly, "2027-01-31")).toBe("2027-02-28");
    expect(nextOccurrence(monthly, "2027-02-28")).toBe("2027-03-31");
    expect(nextOccurrence({ ...monthly, monthDay: 5 }, TODAY)).toBe("2027-01-05");
    expect(addMonths("2026-12-31", -1)).toBe("2026-11-30");
  });
  it("prevé las siguientes sin guardarlas", () => {
    const snapshot = world([task("t", { repeat: week })], [block("t", TODAY, "10:00")]);
    expect(entriesBetween(snapshot, TODAY, "2027-01-04", TODAY).map((entry) => `${entry.kind} ${entry.day}`)).toEqual([`plan ${TODAY}`, "forecast 2026-12-28", "forecast 2026-12-31", "forecast 2027-01-04"]);
    expect(Object.keys(snapshot.blocks)).toHaveLength(1);
  });
  it("mover solo esta deja la serie en su sitio", () => {
    const start = world([task("t", { repeat: week })], [block("t", TODAY, "10:00")]);
    const moved = overlay(start, planTask(start.tasks.t!, "2026-12-26", "12:00", null, start, tools));
    expect(entriesBetween(moved, TODAY, "2026-12-31", TODAY).map((entry) => `${entry.day} ${entry.start}`)).toEqual(["2026-12-26 12:00", "2026-12-28 10:00", "2026-12-31 10:00"]);
    const done = overlay(moved, finishTask(moved.tasks.t!, moved, at("2026-12-26T12:00:00Z")));
    expect(Object.values(done.blocks).find((item) => item.taskId !== "t")).toMatchObject({ day: "2026-12-28", start: "10:00" });
    expect(Object.values(skipOccurrence(start.tasks.t!, start, tools).blocks!)[0]).toMatchObject({ day: "2026-12-28" });
  });
});

describe("calendario", () => {
  it("los cambios de hora de marzo y octubre no mueven nada", () => {
    for (const day of ["2027-03-28", "2026-10-25"]) {
      const snapshot = world([task("t", { appointment: true, repeat: { kind: "every", days: [], every: 1, monthDay: 1 } })], [block("t", addDays(day, -1), "10:00")]);
      const days = entriesBetween(snapshot, addDays(day, -1), addDays(day, 1), addDays(day, -1));
      expect(days.map((entry) => `${entry.day} ${entry.start}`)).toEqual([addDays(day, -1), day, addDays(day, 1)].map((item) => `${item} 10:00`));
      expect(timeOf(new Date(instantAt(day, 10)))).toBe("10:00");
      expect(nextAppointment(snapshot, new Date(instantAt(day, 9)))?.inMinutes).toBe(60);
    }
  });
  it("huecos, carga y solapes", () => {
    const snapshot = world([task("a"), task("b"), task("c")], [block("a", TODAY, "10:00", 60), block("b", TODAY, "10:30", 60), block("c", TODAY, "13:00", 30)]);
    const entries = entriesBetween(snapshot, TODAY, TODAY, TODAY);
    expect(freeGaps(entries, "09:00", "14:00")).toEqual([{ start: "09:00", minutes: 60 }, { start: "11:30", minutes: 90 }, { start: "13:30", minutes: 30 }]);
    expect(overlapping(entries).map((group) => group.map((entry) => entry.task?.id))).toEqual([["a", "b"], ["c"]]);
    expect([loadOf([], "09:00", "21:00"), loadOf(entries, "09:00", "21:00"), loadOf(entries, "09:00", "13:00"), loadOf(entries, "09:00", "10:00")]).toEqual(["free", "light", "balanced", "over"]);
  });
  it("la semana empieza en lunes y el mes va por semanas enteras", () => {
    expect(weekDays(TODAY)[0]).toBe("2026-12-21");
    expect(monthDays(TODAY)[0]).toBe("2026-11-30");
    expect(monthDays("2027-02-10")).toHaveLength(28);
  });
});

describe("lo que puede hacer el asistente", () => {
  const project = buildProject("Web", { id: "p" }, emptySnapshot(), tools);
  const snapshot = world([task("t", { projectId: "p" }), task("cita", { appointment: true })], [block("cita", TODAY, "17:00")], { projects: { p: project } });
  it.each<[Action, string]>([
    [{ type: "plan", taskId: "t", day: TODAY, start: null, minutes: null }, "direct"], [{ type: "plan", taskId: "cita", day: TODAY, start: "18:00", minutes: null }, "confirm"], [{ type: "unplan", taskId: "cita" }, "confirm"],
    [{ type: "postpone", taskId: "cita", date: TODAY }, "confirm"], [{ type: "start", taskId: "t" }, "direct"], [{ type: "tag", taskId: "t", tag: "x" }, "direct"], [{ type: "prioritize", taskId: "t", priority: 3 }, "direct"],
    [{ type: "assign", taskId: "t", projectId: "p" }, "confirm"], [{ type: "project", name: "x", taskId: null }, "confirm"], [{ type: "project_status", projectId: "p", status: "archived" }, "confirm"],
    [{ type: "repeat", taskId: "t", repeat: null }, "confirm"], [{ type: "depend", taskId: "t", onId: "cita" }, "confirm"], [{ type: "delete", taskId: "t", confirmed: true } as unknown as Action, "unavailable"],
  ])("%o", (action, expected) => expect(permissionOf(action, snapshot)).toBe(expected));
  it("una prioridad del asistente queda como sugerida", () => expect(perform({ type: "prioritize", taskId: "t", priority: 3 }, snapshot, tools).changes.tasks!.t).toMatchObject({ priority: 3, prioritySource: "assistant" }));
  it("la confirmación caduca si se mueve el rato", () => {
    const action: Action = { type: "plan", taskId: "cita", day: "2026-12-26", start: null, minutes: null };
    const moved = apply(snapshot, { blocks: { "b-cita": { ...snapshot.blocks["b-cita"]!, start: "18:00" } } }).snapshot;
    expect(versionOf(action, moved)).not.toBe(versionOf(action, snapshot));
    expect(perform(action, snapshot, tools).changes.blocks!["b-cita"]).toMatchObject({ day: "2026-12-26", start: "17:00" });
  });
  it("cerrar un proyecto hace lo que se decidió con sus tareas", () => {
    expect(closeProject(project, "done", "release", snapshot, "x").tasks!.t).toMatchObject({ projectId: null, status: "todo" });
    expect(closeProject(project, "done", "archive", snapshot, "x").tasks!.t!.status).toBe("archived");
    expect(closeProject(project, "paused", "keep", snapshot, "x").tasks).toBeUndefined();
  });
});

describe("qué significa una fecha", () => {
  it.each([["Tengo que mandar el informe para el jueves", "deadline"], ["Mandar el informe el jueves a las 10", "plan"], ["Dentista el jueves a las 10", "appointment"], ["Mandar el informe el jueves", "deadline"]])("%s", (text, kind) =>
    expect(organizeLocally(text, TODAY, "adaptive").items[0]!.date_kind).toBe(kind));
});

describe("copia", () => {
  const snapshot: Snapshot = { ...emptySnapshot(), ...exampleData(tools.now), preferences: { me: { ...DEFAULT_PREFERENCES, ...base(tools), id: "me", tone: "direct", energy: "low", seeded: true, lastActiveDay: TODAY, detectPatterns: true, dayStart: "08:00", dayEnd: "20:00", habitsInCalendar: true, reminders: true, systemNotices: false, noticeNames: false, pastCounted: true, points: true, celebrations: true, sound: false, motion: "all", petHome: true, petDone: true, petReturn: true, period: null, aiComments: false } } };
  it("exportar e importar da los mismos datos", () => expect(readCopy(writeCopy(snapshot, tools.now))).toEqual(snapshot));
  it("rechaza lo que no es una copia sana", () => {
    for (const text of ["", "{}", "[]", '{"app":"otra"}', writeCopy({ ...snapshot, tasks: { x: { id: "x" } as Task } }, tools.now)]) expect(readCopy(text)).toBeNull();
  });
});

it("con 500 tareas, elegir y pintar el mes es rápido", () => {
  const tasks = Array.from({ length: 500 }, (_, index) => task(`t${index}`, { microactions: [step("a", true), step("b")], dependsOn: index ? [{ taskId: `t${index - 1}`, confirmed: index % 3 === 0 }] : [] }));
  const snapshot = world(tasks, tasks.map((item, index) => block(item.id, addDays(TODAY, index % 30), "10:00")));
  const start = performance.now();
  rank(snapshot); entriesBetween(snapshot, TODAY, addDays(TODAY, 30), TODAY);
  expect(performance.now() - start).toBeLessThan(150);
});
