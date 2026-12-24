import { describe, expect, it } from "vitest";
import { understandLocally } from "@/ai/local-understanding";
import { readCopy, writeCopy } from "@/data/backup";
import { buildTask, finishTask, stepDone, type Tools } from "../actions";
import { applyChanges, mergeChanges, undoChange, type Changes } from "../changes";
import { addDays, instantAt } from "../dates";
import { logId, ruleOf } from "../habits";
import { withRelations } from "../relations";
import { emptySnapshot, type ActivityEvent, type Category, type Energy, type Habit, type HabitLog, type Preferences, type Project, type Routine, type Snapshot, type Task } from "../types";
import { ANALYSIS_QUESTIONS, answer, JUDGES, safeComment } from "./answers";
import { actionsCsv, daysCsv, DEFAULT_CHOICES, toCsv } from "./export";
import { factsOf } from "./facts";
import { habitView, returnsOf, routineView } from "./habits";
import { allInsights, changed, EVIDENCE, insightsOf } from "./insights";
import { activityBy, compare, figuresIn, METRICS, summary, timeIn, worldOf } from "./metrics";
import { before, buckets, periodOf, spanText } from "./periods";
import { groupsBy, measured, outcomes, precisionOf, progressAt, projectsView, putOff } from "./tasks";
import { byEnergy, byPart, byWeekday, calendar } from "./time";

const TODAY = "2026-12-24", NOW = new Date(`${TODAY}T10:00:00+01:00`);
let count = 0;
const at = (day: string, hour = 10) => instantAt(day, hour);
const stored = (day: string, id = `x${++count}`) => ({ id, rev: "", createdAt: at(day), example: false });
const toolsAt = (day: string, hour = 10): Tools => ({ id: () => `id${++count}`, now: new Date(at(day, hour)), energy: "medium" });
const put = (snapshot: Snapshot, changes: Changes): Snapshot => applyChanges(snapshot, withRelations(snapshot, changes), { id: `c${++count}`, at: "", actor: "user", summary: "", why: "" }).snapshot;
const event = (type: ActivityEvent["type"], day: string, over: Partial<ActivityEvent> = {}, hour = 10): Changes => { const own = { ...stored(day), createdAt: at(day, hour) }; return { events: { [own.id]: { ...own, type, taskId: null, category: null, energy: "medium", minutes: null, ...over } } }; };
type Steps = [doneOn: string | null, hour?: number, minutes?: number][];
const makeTask = (title: string, category: Category, created: string, over: Partial<Task> = {}, steps: Steps = []): Task => ({ ...buildTask(title, category, { status: "todo" }, toolsAt(created)), ...stored(created), microactions: steps.map(([day, hour = 10, minutes = 10], index) => ({ id: `s${++count}`, title: `Paso ${index + 1}`, minutes, doneAt: day && at(day, hour) })), ...over });
const add = (snapshot: Snapshot, ...tasks: Task[]) => ({ ...snapshot, tasks: { ...snapshot.tasks, ...Object.fromEntries(tasks.map((task) => [task.id, task])) } });
const makeHabit = (name: string, over: Partial<Habit> = {}): Habit => ({ ...stored("2026-09-01", name), name, description: "", notes: "", category: "Personal", shape: "circle", tone: "blue", effort: "low", time: null, startDay: "2026-09-01", plans: [{ from: "2026-09-01", rule: ruleOf({ kind: "weekly", times: 3 }), measure: null }], versions: null, pauses: [], reminder: null, status: "active", ...over });
const log = (habit: Habit, day: string, state: HabitLog["state"] = "done", hour: number | null = 9): HabitLog => ({ ...stored(day, logId(habit.id, day)), habitId: habit.id, day, state, target: null, entries: state === "skipped" ? [] : [{ at: hour === null ? at(addDays(day, 1)) : at(day, hour), amount: null, level: null, energy: "medium" }] });
const withHabits = (snapshot: Snapshot, habits: Habit[], logs: HabitLog[]): Snapshot => ({ ...snapshot, habits: { ...snapshot.habits, ...Object.fromEntries(habits.map((habit) => [habit.id, habit])) }, habitLogs: { ...snapshot.habitLogs, ...Object.fromEntries(logs.map((item) => [item.id, item])) } });
const project = (name: string, over: Partial<Project> = {}): Project => ({ ...stored("2026-10-01", name), name, description: "", category: null, shape: "circle", tone: "blue", startDate: null, targetDate: null, status: "active", statusBefore: null, notes: "", completedAt: null, firstSteps: [], ...over });
const see = (snapshot: Snapshot, key: Parameters<typeof periodOf>[0] = "mes", custom?: Parameters<typeof periodOf>[2]) => worldOf(snapshot, periodOf(key, TODAY, custom), TODAY);
const figures = (snapshot: Snapshot, key: Parameters<typeof periodOf>[0] = "mes") => { const world = see(snapshot, key), all = figuresIn(snapshot, world.list); return [all.tasks.value, all.tasks.half, all.steps.value, all.steps.half, all.habits.value, all.habits.half, all.projects.value]; };

/** Three months whose results are worked out by hand, below. */
function history(): Snapshot {
  const casa = project("Mudanza"), leer = makeHabit("Leer"), agua = makeHabit("Regar", { plans: [{ from: "2026-09-01", rule: ruleOf({ kind: "every", every: 2 }), measure: null }] });
  let snapshot: Snapshot = { ...emptySnapshot(), projects: { Mudanza: casa } };
  snapshot = add(snapshot,
    // October: one task finished, two steps.
    makeTask("Pedir cajas", "Casa", "2026-10-05", { status: "done", completedAt: at("2026-10-12"), projectId: "Mudanza", estimateMin: 20, estimateBy: "user", actualMin: 30 }, [["2026-10-10"], ["2026-10-12"]]),
    // November: one task finished with one step, another step elsewhere.
    makeTask("Llamar al casero", "Casa", "2026-11-02", { status: "done", completedAt: at("2026-11-10"), projectId: "Mudanza" }, [["2026-11-09"]]),
    makeTask("Informe", "Trabajo", "2026-11-03", { status: "doing", priority: 3 }, [["2026-11-20"], ["2026-12-03", 17], ["2026-12-14", 17], [null]]),
    // December: two finished, one archived, one still to do.
    makeTask("Empaquetar", "Casa", "2026-12-01", { status: "done", completedAt: at("2026-12-15"), projectId: "Mudanza" }, [["2026-12-14"], ["2026-12-15"]]),
    makeTask("Comprar cinta", "Casa", "2026-12-02", { status: "done", completedAt: at("2026-12-05", 21) }),
    makeTask("Vender la mesa", "Casa", "2026-12-03", { status: "archived" }),
    makeTask("Cambiar la dirección", "Gestiones", "2026-12-10", { projectId: "Mudanza" }, [[null]]));
  return withHabits(snapshot, [leer, agua], [...["2026-11-24", "2026-11-26", "2026-12-01", "2026-12-03", "2026-12-08", "2026-12-15", "2026-12-17", "2026-12-19"].map((day) => log(leer, day)), log(leer, "2026-12-22", "partial"), log(leer, "2026-12-23", "skipped"),
    ...["2026-12-02", "2026-12-04", "2026-12-07", "2026-12-09"].map((day) => log(agua, day, "done", 20))]);
}

describe("cifras calculadas a mano", () => {
  it("coinciden en cada periodo", () => {
    const snapshot = history();
    // Tasks, tasks moved but open, steps, half steps, habits, half habits, projects.
    expect(figures(snapshot)).toEqual([2, 1, 4, 0, 10, 1, 1]);
    expect(figures(snapshot, "mes-pasado")).toEqual([1, 1, 2, 0, 2, 0, 1]);
    expect(figures(snapshot, "semana")).toEqual([0, 0, 0, 0, 0, 1, 0]);
    expect(figures(snapshot, "semana-pasada")).toEqual([1, 1, 3, 0, 3, 0, 1]);
    expect(figures(snapshot, "3-meses")).toEqual([4, 1, 8, 0, 12, 1, 1]);
  });
  it("salen igual en la pantalla, el asistente y los dos CSV", () => {
    const snapshot = history(), world = see(snapshot);
    expect(answer("progress", "mes", snapshot, TODAY).figures.map(({ value }) => value)).toEqual([2, 4, 10, 1]);
    expect(answer("progress", "mes", snapshot, TODAY).text).toMatch(/has terminado 2 tareas, has dado 4 pasos y has estado con tus hábitos 10 veces/);
    const rows = daysCsv(world, DEFAULT_CHOICES).trim().split("\r\n").slice(1).map((line) => line.split(";").map(Number));
    expect(rows).toHaveLength(24);
    expect([1, 2, 3, 4].map((column) => rows.reduce((sum, row) => sum + row[column]!, 0))).toEqual([2, 4, 10, 1]);
    const actions = actionsCsv(world, DEFAULT_CHOICES).trim().split("\r\n").slice(1);
    expect(["Tarea", "Paso", "Hábito"].map((kind) => actions.filter((line) => line.includes(`;${kind};Entero;`)).length)).toEqual([2, 4, 10]);
    expect(activityBy(world.list, world.period, "semana").reduce((sum, item) => sum + item.step + item.task + item.habit, 0)).toBe(17);
  });
  it("cada cifra enseña tantos registros como dice", () => {
    for (const key of ["mes", "3-meses", "semana"] as const) { const snapshot = history(), world = see(snapshot, key); for (const figure of Object.values(figuresIn(snapshot, world.list))) { expect(figure.rows).toHaveLength(figure.value); expect(figure.halfRows).toHaveLength(figure.half); } }
    for (const definition of Object.values(METRICS)) for (const text of Object.values(definition)) expect(text.length).toBeGreaterThan(4);
  });
  it("lo creado en diciembre, según cómo está", () => {
    const { total, parts, rows } = outcomes(see(history()));
    expect(total).toBe(4); expect(rows).toHaveLength(4);
    expect(parts.map(({ value }) => value)).toEqual([2, 0, 1, 1]);
  });
  it("por área, por proyecto y por prioridad suman lo mismo", () => {
    const world = see(history());
    expect(groupsBy(world, "area")).toEqual([{ name: "Casa", task: 2, step: 2 }, { name: "Trabajo", task: 0, step: 2 }]);
    expect(groupsBy(world, "proyecto")).toEqual([{ name: "Mudanza", task: 1, step: 2 }, { name: "Sin proyecto", task: 1, step: 2 }]);
    expect(groupsBy(world, "prioridad")).toEqual([{ name: "Alta", task: 0, step: 2 }, { name: "Sin prioridad", task: 2, step: 2 }]);
  });
  it("un ejemplo nunca cuenta", () => {
    const snapshot = history(), example = Object.fromEntries(Object.entries(snapshot).map(([name, records]) => [name, Object.fromEntries(Object.entries(records).map(([id, record]) => [id, { ...record, example: true }]))])) as unknown as Snapshot;
    expect(factsOf(example)).toMatchObject({ list: [], first: null });
  });
});

describe("periodos y comparaciones", () => {
  it("un jueves se compara con los mismos cuatro días", () => {
    const week = periodOf("semana", TODAY);
    expect(week).toMatchObject({ from: "2026-12-21", to: TODAY, days: 4, open: true });
    expect(before(week, "2026-01-01")).toEqual({ from: "2026-12-14", to: "2026-12-17" });
    expect(before(periodOf("mes", TODAY), "2026-01-01")).toEqual({ from: "2026-11-01", to: "2026-11-24" });
    expect(before(periodOf("ano", TODAY), "2024-01-01")).toEqual({ from: "2025-01-01", to: "2025-12-24" });
  });
  it("siempre con los mismos días, sea cual sea la fecha", () => {
    for (let day = "2027-12-25"; day < "2028-04-05"; day = addDays(day, 1)) for (const key of ["semana", "semana-pasada", "mes", "mes-pasado", "3-meses", "6-meses", "ano"] as const) {
      const period = periodOf(key, day), other = before(period, "2020-01-01")!;
      expect(Math.round((Date.parse(other.to) - Date.parse(other.from)) / 86_400_000) + 1, `${key} ${day}`).toBe(period.days);
      expect(other.to < period.from && period.to <= day, `${key} ${day}`).toBe(true);
    }
  });
  it("sin datos anteriores suficientes no compara, y lo dice", () => {
    const snapshot = add(emptySnapshot(), makeTask("Algo", "Casa", "2026-12-20", { status: "done", completedAt: at("2026-12-20") }));
    expect(compare(see(snapshot, "semana"))).toMatch(/primeros registros son del 20 de diciembre/);
    expect(compare(see(history()))).toMatchObject({ rows: [["Tareas terminadas", 2, 1], ["Pasos dados", 4, 2], ["Veces con tus hábitos", 10, 1]] });
  });
  it("escribe las fechas y ordena las elegidas al revés", () => {
    expect(spanText(periodOf("mes", TODAY), TODAY)).toBe("del 1 al 24 de diciembre");
    expect(spanText({ from: "2025-12-29", to: "2026-01-04" }, TODAY)).toBe("del 29 de diciembre de 2025 al 4 de enero");
    expect(periodOf("fechas", TODAY, { from: "2026-12-20", to: "2026-12-10" })).toMatchObject({ from: "2026-12-10", to: "2026-12-20" });
    expect(periodOf("fechas", TODAY, { from: "2026-12-20", to: "2027-03-01" }).to).toBe(TODAY);
  });
  it("los grupos incompletos se marcan y no pierden ningún día", () => {
    const list = buckets(periodOf("mes", TODAY), "semana");
    expect(list.map(({ from, cut }) => [from, cut])).toEqual([["2026-12-01", true], ["2026-12-07", false], ["2026-12-14", false], ["2026-12-21", true]]);
    expect(buckets({ from: "2028-02-01", to: "2028-02-29" }, "mes")).toEqual([{ from: "2028-02-01", to: "2028-02-29", cut: false }]);
  });
});

describe("no se cuenta dos veces ni de menos", () => {
  const start = () => add(emptySnapshot(), { ...makeTask("Ordenar", "Casa", "2026-12-01", {}, [[null], [null]]), id: "t" });
  const mark = (snapshot: Snapshot, index: number, day: string) => put(snapshot, stepDone(snapshot.tasks.t!, snapshot.tasks.t!.microactions[index]!.id, null, toolsAt(day)));
  it("desmarcar un paso y volver a marcarlo cuenta uno, el día de la última vez", () => {
    let snapshot = mark(start(), 0, "2026-12-02");
    snapshot = put(snapshot, { tasks: { t: { ...snapshot.tasks.t!, microactions: snapshot.tasks.t!.microactions.map((step) => ({ ...step, doneAt: null })) } } });
    expect(figures(snapshot)[2]).toBe(0);
    snapshot = mark(snapshot, 0, "2026-12-05");
    expect(factsOf(snapshot).list.map(({ kind, day }) => [kind, day])).toEqual([["step", "2026-12-05"]]);
  });
  it("reabrir y terminar otra vez cuenta una", () => {
    let snapshot = put(start(), finishTask(start().tasks.t!, start(), toolsAt("2026-12-03")));
    snapshot = put(snapshot, { tasks: { t: { ...snapshot.tasks.t!, status: "todo", completedAt: null } } });
    expect(figures(snapshot)[0]).toBe(0);
    snapshot = put(snapshot, finishTask(snapshot.tasks.t!, snapshot, toolsAt("2026-12-08")));
    expect(factsOf(snapshot).list.map(({ kind, day }) => [kind, day])).toEqual([["task", "2026-12-08"]]);
  });
  it("deshacer lo quita del todo", () => {
    const first = start(), changes = withRelations(first, stepDone(first.tasks.t!, first.tasks.t!.microactions[0]!.id, 12, toolsAt("2026-12-02")));
    const { snapshot, entry } = applyChanges(first, changes, { id: "c", at: "", actor: "user", summary: "", why: "" });
    expect([figures(snapshot)[2], timeIn(factsOf(snapshot), periodOf("mes", TODAY)).value]).toEqual([1, 12]);
    const back = undoChange(snapshot, entry)!.snapshot;
    expect([figures(back)[2], timeIn(factsOf(back), periodOf("mes", TODAY)).value]).toEqual([0, 0]);
  });
  it("al borrar para siempre queda lo hecho sin su nombre, y solo lo que era verdad", () => {
    let snapshot = mark(start(), 0, "2026-12-02");
    // Ticked by mistake, unticked, and finished twice.
    snapshot = mark(snapshot, 1, "2026-12-03");
    snapshot = put(snapshot, { tasks: { t: { ...snapshot.tasks.t!, microactions: snapshot.tasks.t!.microactions.map((step, index) => (index ? { ...step, doneAt: null } : step)) } } });
    snapshot = put(snapshot, finishTask(snapshot.tasks.t!, snapshot, toolsAt("2026-12-04")));
    snapshot = put(snapshot, finishTask(snapshot.tasks.t!, snapshot, toolsAt("2026-12-06")));
    const seen = figures(snapshot);
    const gone = put({ ...snapshot, insights: { a: { ...stored(TODAY, "a"), key: "k", state: "saved", title: "«Ordenar» va bien", text: "Es «Ordenar».", facts: ["«Ordenar»: 3"], from: TODAY, to: TODAY, value: 1 } } }, { tasks: { t: null } });
    expect(figures(gone)).toEqual(seen);
    expect(figuresIn(gone, see(gone).list).tasks.rows[0]).toMatchObject({ title: "Algo que ya no tienes", href: null });
    expect(factsOf(gone).list.map(({ day }) => day)).toEqual(["2026-12-02", "2026-12-06"]);
    expect(JSON.stringify(gone)).not.toMatch(/Ordenar/);
  });
  it("un hábito borrado deja sus veces, sin nombre", () => {
    const habit = makeHabit("Correr"), first = withHabits(emptySnapshot(), [habit], []);
    const marked = put(first, { habitLogs: { [logId("Correr", "2026-12-10")]: log(habit, "2026-12-10") } }), gone = put(marked, { habits: { Correr: null } });
    expect([figures(marked)[4], figures(gone)[4]]).toEqual([1, 1]);
    expect(see(gone).list[0]).toMatchObject({ title: null, at: null });
  });
  it("unir dos tareas no repite sus pasos, y terminar un paso no cuenta sus trozos", () => {
    const one = makeTask("A", "Casa", "2026-12-01", {}, [["2026-12-02"]]), two = { ...makeTask("B", "Casa", "2026-12-01", { status: "archived" }), microactions: one.microactions };
    expect(figures(add(emptySnapshot(), one, two))[2]).toBe(1);
    const piece = makeTask("C", "Casa", "2026-12-01", {}, [["2026-12-02"], ["2026-12-02"]]); piece.microactions[1]!.pieceOf = piece.microactions[0]!.id;
    expect(figures(add(emptySnapshot(), piece))[2]).toBe(1);
  });
});

describe("fechas", () => {
  it("creada, límite, prevista y hecha no se mezclan", () => {
    const snapshot = add(emptySnapshot(), makeTask("Pagar", "Gestiones", "2026-11-20", { deadline: "2026-12-10", deadlineConfirmed: true, status: "done", completedAt: at("2026-12-14") }));
    snapshot.blocks.b = { ...stored("2026-11-20", "b"), taskId: Object.keys(snapshot.tasks)[0]!, day: "2026-12-12", start: null, minutes: 30 };
    expect(factsOf(snapshot).list.map(({ day }) => day)).toEqual(["2026-12-14"]);
    expect([outcomes(see(snapshot)).total, outcomes(see(snapshot, "mes-pasado")).total]).toEqual([0, 1]);
  });
  it("cambios de hora, medianoche y año bisiesto", () => {
    const done = (iso: string) => ({ ...makeTask("x", "Casa", "2024-01-01", { status: "done" }), completedAt: iso });
    const snapshot = add(emptySnapshot(), done("2026-03-28T23:30:00.000Z"), done("2026-03-29T21:59:00.000Z"), done("2026-03-29T22:00:00.000Z"), done("2026-10-24T21:59:00.000Z"), done("2026-10-24T22:00:00.000Z"), done("2026-10-25T22:59:00.000Z"), done("2026-10-25T23:00:00.000Z"), done("2028-02-29T22:59:00.000Z"));
    expect(factsOf(snapshot).list.map(({ day }) => day)).toEqual(["2026-03-29", "2026-03-29", "2026-03-30", "2026-10-24", "2026-10-25", "2026-10-25", "2026-10-26", "2028-02-29"]);
  });
  it("cambiar frecuencia, área o estimación no cambia lo que ya pasó", () => {
    const snapshot = history(), rule = ruleOf({ kind: "weekly", times: 7 }), world = see(snapshot), old = habitView(snapshot.habits.Leer!, world);
    const next = { ...snapshot.habits.Leer!, plans: [...snapshot.habits.Leer!.plans, { from: "2026-12-14", rule, measure: null }] }, view = habitView(next, see({ ...snapshot, habits: { ...snapshot.habits, Leer: next } }));
    expect(old.weeks.map(({ target }) => target)).toEqual([3, 3, 3, 3]);
    expect(view.weeks.map(({ target }) => target)).toEqual([3, 3, 7, 7]); expect(view.changed).toBe(true); expect(view.done).toBe(old.done);
    let done = add(emptySnapshot(), { ...makeTask("x", "Casa", "2026-12-01", { estimateMin: 20, estimateBy: "user", actualMin: 40 }), id: "t" });
    done = put(done, finishTask(done.tasks.t!, done, toolsAt("2026-12-05")));
    done = put(done, { tasks: { t: { ...done.tasks.t!, estimateMin: 40, estimateBy: "assistant" } } });
    expect(measured({ snapshot: done, facts: factsOf(done) }, periodOf("mes", TODAY)).list[0]).toMatchObject({ estimate: 20, by: "user", ratio: 2 });
  });
  it("antes del primer registro no hay datos, que no es lo mismo que cero", () => {
    const snapshot = add(emptySnapshot(), makeTask("x", "Casa", "2026-12-10")), [month] = calendar(see(snapshot), "all");
    expect(month!.days.filter(({ unknown }) => unknown).map(({ day }) => day).at(-1)).toBe("2026-12-09");
    expect(byWeekday(see(snapshot)).reduce((sum, { days }) => sum + days, 0)).toBe(15);
    expect(month!.days.at(-1)!.day).toBe(TODAY);
  });
});

describe("tareas, proyectos y tiempo", () => {
  it("un proyecto sin partes que medir no tiene porcentaje, y su pasado se reconstruye", () => {
    const snapshot = history(), tasks = Object.values(snapshot.tasks).filter((task) => task.projectId === "Mudanza");
    expect(progressAt([], TODAY, TODAY)).toBeNull();
    expect(progressAt(tasks, "2026-10-04", TODAY)).toBeNull();
    expect(progressAt(tasks, "2026-10-06", TODAY)!.percent).toBe(0);
    expect(progressAt(tasks, "2026-11-30", TODAY)!.percent).toBe(100);
    const [view] = projectsView(see(snapshot), "semana");
    expect(view).toMatchObject({ done: 3, pending: 1, last: "2026-12-15", created: "2026-10-01" });
    expect(view!.line.at(-1)!.percent).toBe(view!.progress!.percent);
  });
  it("5 de 10 pasos es la mitad", () => {
    const task = makeTask("Grande", "Casa", "2026-12-01", { projectId: "p", status: "doing" }, Array.from({ length: 10 }, (_, index) => [index < 5 ? "2026-12-02" : null]));
    expect(progressAt([task], TODAY, TODAY)!.percent).toBe(50);
  });
  it("aplazar es solo «Ahora no», una vez por tarea y sobre las que había", () => {
    let snapshot = add(emptySnapshot(), ...["a", "b", "c"].map((id) => ({ ...makeTask(id, "Gestiones", "2026-12-01"), id })), { ...makeTask("d", "Gestiones", "2026-10-01", { status: "done", completedAt: at("2026-10-03") }), id: "d" });
    for (const day of ["2026-12-05", "2026-12-06"]) snapshot = put(snapshot, event("postponed", day, { taskId: "a" }));
    expect(putOff({ snapshot, facts: factsOf(snapshot) }, periodOf("mes", TODAY))).toMatchObject([{ category: "Gestiones", postponed: 1, open: 3 }]);
  });
  it("sin tiempo medido se deja fuera, y no se mezcla quién calculó", () => {
    const snapshot = add(emptySnapshot(), ...([["user", 30], ["user", null], ["assistant", 10], [undefined, 20]] as const).map(([estimateBy, actualMin]) => makeTask("x", "Casa", "2026-12-01", { status: "done", completedAt: at("2026-12-05"), estimateMin: 20, estimateBy, actualMin })));
    const { list, finished } = measured({ snapshot, facts: factsOf(snapshot) }, periodOf("mes", TODAY));
    expect(finished).toBe(4); expect(list.map(({ by, ratio }) => [by, ratio])).toEqual([["user", 1.5], ["assistant", 0.5], ["unknown", 1]]);
    expect(precisionOf("", list).ratio).toBe(1);
  });
});

describe("hábitos y rutinas", () => {
  it("cada dos días, hecho un día después, no es ni tarde ni irregular", () => {
    const snapshot = history(), view = habitView(snapshot.habits.Regar!, see(snapshot));
    expect(view).toMatchObject({ done: 4, interval: 2, perWeek: null });
    expect(view.weeks.every(({ target }) => target === null)).toBe(true);
    expect(view.note).toMatch(/Lo habitual ha sido cada 2 días/);
  });
  it("compara solo semanas enteras y sin pausa", () => {
    const snapshot = history(), view = habitView(snapshot.habits.Leer!, see(snapshot));
    expect(view.weeks.map(({ done, cut }) => [done, cut])).toEqual([[2, true], [1, false], [3, false], [0, true]]);
    expect(view).toMatchObject({ done: 8 - 2, half: 1, skipped: 1, perWeek: { real: 2, target: 3, weeks: 2 } });
    const resting = { ...snapshot.habits.Leer!, pauses: [{ from: "2026-12-08", to: "2026-12-12" }] };
    expect(habitView(resting, see(snapshot)).perWeek).toEqual({ real: 3, target: 3, weeks: 1 });
  });
  it("una rutina a medias cuenta como la mitad, y los días sin empezar no salen", () => {
    const habits = Array.from({ length: 10 }, (_, index) => makeHabit(`h${index}`, { plans: [{ from: "2026-09-01", rule: ruleOf({ kind: "weekdays" }), measure: null }] })), ids = habits.map(({ id }) => id);
    const routine: Routine = { ...stored("2026-09-01", "r"), name: "Noche", part: "evening", time: null, days: [0, 1, 2, 3, 4, 5, 6], habitIds: ids, reminder: null, status: "active" };
    const snapshot: Snapshot = { ...withHabits(emptySnapshot(), habits, [...habits.slice(0, 5).map((habit) => log(habit, "2026-12-10")), log(habits[9]!, "2026-12-10", "skipped")]), routines: { r: routine }, routineLogs: Object.fromEntries(["2026-12-10", "2026-12-11"].map((day) => [`r@${day}`, { ...stored(day, `r@${day}`), routineId: "r", day, habitIds: ids, due: ids, closed: true }])) };
    const view = routineView(routine, { snapshot, period: periodOf("mes", TODAY) });
    expect(view).toMatchObject({ whole: 0, part: 1, done: 5, total: 10, percent: 50 });
    expect(view.steps.find(({ id }) => id === "h9")).toMatchObject({ done: 0, skipped: 1, days: 1 });
  });
  it("volver solo dice el día de vuelta, y una pausa no es dejarlo", () => {
    const habit = makeHabit("Nadar"), logs = ["2026-10-01", "2026-10-04", "2026-10-07", "2026-12-10"].map((day) => log(habit, day));
    expect(returnsOf(see(withHabits(emptySnapshot(), [habit], logs)))).toMatchObject([{ day: "2026-12-10" }]);
    expect(returnsOf(see(withHabits(emptySnapshot(), [{ ...habit, pauses: [{ from: "2026-10-10", to: "2026-12-01" }] }], logs)))).toEqual([]);
  });
});

describe("tiempo y energía", () => {
  it("sin decir la energía ese día, no cuenta", () => {
    let snapshot = add(emptySnapshot(), makeTask("x", "Casa", "2026-12-01", {}, [["2026-12-02", 9], ["2026-12-02", 18], ["2026-12-03", 18]]));
    snapshot = put(snapshot, event("energy", "2026-12-02", { energy: "low" }, 12));
    const [low, medium] = byEnergy(see(snapshot));
    expect(low).toMatchObject({ days: 1, step: 1 }); expect(medium).toMatchObject({ days: 0, step: 0 });
  });
  it("lo apuntado otro día cuenta para su día, pero no tiene hora", () => {
    const habit = makeHabit("Leer"), world = see(withHabits(emptySnapshot(), [habit], [log(habit, "2026-12-10", "done", null), log(habit, "2026-12-11", "done", 21)]));
    expect(byPart(world.list).map(({ value }) => value)).toEqual([0, 0, 1, 0]);
    expect(world.list.map(({ day }) => day)).toEqual(["2026-12-10", "2026-12-11"]);
  });
});

// --- Observations -------------------------------------------------------------------

/** A small generator, always the same for the same seed. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Someone without any pattern: everything is chance. */
function chance(seed: number): Snapshot {
  const roll = dice(seed), pick = <T,>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!, hour = () => { const value = roll() * 16; return 8 + Math.floor(value); };
  const areas = ["Casa", "Trabajo", "Gestiones", "Personal"] as const, days = Array.from({ length: 98 }, (_, index) => addDays(TODAY, index - 98));
  const tasks: Task[] = [], events: ActivityEvent[] = [];
  for (const day of days) {
    if (roll() < 0.6) events.push({ ...stored(day), createdAt: at(day, 7), type: "energy", taskId: null, category: null, energy: pick<Energy>(["low", "medium", "high"]), minutes: null });
    // Some days hold much more than others, as in life.
    const many = roll() < 0.3 ? 0 : Math.floor(-Math.log(1 - roll()) * 2.2);
    for (let index = 0; index < many; index++) {
      const own = makeTask("x", pick(areas), day, { status: "done", completedAt: at(day, hour()), estimateMin: 20, estimateBy: "user", actualMin: roll() < 0.4 ? Math.round(20 * 2 ** (roll() * 2 - 1)) : null }, roll() < 0.6 ? [[day, hour(), pick([5, 10, 15, 20, 30])]] : []);
      tasks.push(own);
      if (roll() < 0.3) events.push({ ...stored(day), type: "postponed", taskId: own.id, category: own.category, energy: "medium", minutes: null });
    }
  }
  const habit = makeHabit("Leer"), logs = days.filter((_, index) => index % 7 < 3 ? roll() < 2 : false).map((day) => log(habit, day, "done", hour()));
  return withHabits({ ...add(emptySnapshot(), ...tasks), events: Object.fromEntries(events.map((item) => [item.id, item])) }, [{ ...habit, plans: [{ ...habit.plans[0]!, rule: ruleOf({ kind: "weekly", times: 3 }) }] }], roll() < 2 ? logs.map((item) => item) : []);
}
const keys = (snapshot: Snapshot) => allInsights(snapshot, TODAY).map(({ key }) => key);

describe("observaciones", () => {
  it("con historias al azar no ve nada en al menos 95 de cada 100", () => {
    const found = Array.from({ length: 200 }, (_, seed) => { const snapshot = chance(seed + 1); return keys({ ...snapshot, habitLogs: {} }); }).filter((list) => list.length);
    expect(found.length, JSON.stringify(found)).toBeLessThanOrEqual(10);
  });
  const weekly = (count: number, extra: (monday: string, index: number) => Task[]) => { const first = addDays("2026-12-21", -7 * count); return add(emptySnapshot(), ...Array.from({ length: count }, (_, index) => extra(addDays(first, 7 * index), index)).flat()); };
  const done = (day: string, hour = 10, category: Category = "Casa", over: Partial<Task> = {}) => makeTask("x", category, day, { status: "done", completedAt: at(day, hour), ...over });
  const usual = (monday: string, index: number) => [done(monday, 9), done(addDays(monday, 1), 15), done(addDays(monday, 3), 21), done(addDays(monday, 4 + (index % 2)), 12)];
  it("un día que destaca necesita seis semanas, y no vale un solo día excepcional", () => {
    const wednesdays = (count: number) => weekly(count, (monday, index) => [...usual(monday, index), ...Array.from({ length: 5 }, (_, turn) => done(addDays(monday, 2), [9, 12, 15, 17, 21][turn]))]);
    expect(keys(wednesdays(6))).toContain("weekday"); expect(keys(wednesdays(5))).not.toContain("weekday");
    expect(allInsights(wednesdays(8), TODAY).find(({ key }) => key === "weekday")!.title).toBe("Los miércoles concentran más actividad");
    expect(keys(weekly(8, (monday, index) => [...usual(monday, index), ...(index === 3 ? Array.from({ length: 40 }, () => done(addDays(monday, 2))) : [])]))).not.toContain("weekday");
  });
  it("los días fijos de un hábito no son un descubrimiento", () => {
    const habit = makeHabit("Nadar", { plans: [{ from: "2026-09-01", rule: ruleOf({ kind: "weekdays", days: [3] }), measure: null }] });
    const snapshot = withHabits(weekly(8, (monday, index) => usual(monday, index)), [habit], Array.from({ length: 8 }, (_, index) => log(habit, addDays("2026-12-23", -7 * (index + 1)))));
    expect(keys(snapshot)).not.toContain("weekday");
  });
  it("lo que se aplaza: cinco sí, cuatro no", () => {
    const make = (off: number) => { let snapshot = add(emptySnapshot(), ...Array.from({ length: 8 }, (_, index) => ({ ...makeTask("g", "Gestiones", "2026-12-01"), id: `g${index}` })), ...Array.from({ length: 14 }, (_, index) => done(addDays("2026-12-02", index)))); for (let index = 0; index < off; index++) snapshot = put(snapshot, event("postponed", "2026-12-10", { taskId: `g${index}` })); return snapshot; };
    expect(EVIDENCE.putOff).toBe(5); expect(keys(make(5))).toContain("putoff:Gestiones"); expect(keys(make(4))).not.toContain("putoff:Gestiones");
  });
  it("lo previsto y lo real: cinco tareas y un 25 %, no menos", () => {
    const make = (many: number, ratio: number, by: Task["estimateBy"] | null = "user") => add(emptySnapshot(), ...Array.from({ length: many }, (_, index) => done(addDays("2026-12-01", index), 10, "Gestiones", { estimateMin: 100, estimateBy: by ?? undefined, actualMin: Math.round(ratio * 100) + (index % 2) })), ...Array.from({ length: 10 }, (_, index) => done(addDays("2026-12-01", index))));
    expect(keys(make(5, 1.25))).toContain("estimate:Gestiones"); expect(keys(make(4, 1.5))).not.toContain("estimate:Gestiones"); expect(keys(make(5, 1.2))).not.toContain("estimate:Gestiones"); expect(keys(make(5, 1.5, null))).not.toContain("estimate:Gestiones");
  });
  it("los pasos pequeños: diez sí, nueve no", () => {
    const make = (many: number) => add(emptySnapshot(), makeTask("Grande", "Casa", "2026-12-01", { status: "doing" }, [...Array.from({ length: many }, (_, index): Steps[number] => [addDays("2026-12-05", index)]), [null]]), done("2026-12-02"));
    expect(keys(make(10))).toContain("small"); expect(keys(make(9))).not.toContain("small");
  });
  it("la energía: ocho días de cada, no siete", () => {
    const make = (many: number) => { let snapshot = emptySnapshot(); const steps: Steps = [], changes: Changes[] = []; for (let index = 0; index < 20; index++) { const day = addDays("2026-12-01", index); if (index >= many && index < 10) continue; changes.push(event("energy", day, { energy: index < 10 ? "low" : "high" }, 8)); steps.push([day, 10, index < 10 ? 5 + (index % 2) : 25 + (index % 3)]); } snapshot = add(snapshot, makeTask("x", "Casa", "2026-12-01", { status: "done", completedAt: at("2026-12-20") }, steps)); return put(snapshot, mergeChanges(...changes)); };
    expect(keys(make(8))).toContain("energy-size"); expect(keys(make(7))).not.toContain("energy-size");
  });
  it("menos de dos semanas o de diez avances: nada", () => {
    expect(allInsights(add(emptySnapshot(), makeTask("x", "Casa", "2026-12-11", {}, Array.from({ length: 12 }, () => ["2026-12-12"]))), TODAY)).toEqual([]);
    expect(allInsights(emptySnapshot(), TODAY)).toEqual([]);
  });
  it("un tratamiento nunca recibe observaciones", () => {
    const habit = makeHabit("Tomar la medicación", { plans: [{ from: "2026-09-01", rule: ruleOf({ kind: "every", every: 1 }), measure: null }] });
    const snapshot = withHabits(emptySnapshot(), [habit], Array.from({ length: 25 }, (_, index) => log(habit, addDays("2026-10-01", index * 3))));
    expect(allInsights(snapshot, TODAY)).toEqual([]);
    expect(habitView(habit, see(snapshot)).note).toBe("");
    expect(actionsCsv(see(snapshot), DEFAULT_CHOICES)).not.toMatch(/medicación/); expect(actionsCsv(see(snapshot), { ...DEFAULT_CHOICES, treatments: true })).toMatch(/medicación/);
  });
  it("guardar, descartar y volver solo si cambia", () => {
    const snapshot = add(emptySnapshot(), makeTask("Grande", "Casa", "2026-12-01", { status: "doing" }, Array.from({ length: 12 }, (_, index): Steps[number] => [index < 11 ? addDays("2026-12-05", index) : null])));
    const [item] = insightsOf(snapshot, TODAY), record = { ...stored(TODAY, "d"), key: item!.key, state: "dismissed" as const, title: "", text: "", facts: [], from: TODAY, to: TODAY, value: item!.value };
    expect(insightsOf({ ...snapshot, insights: { d: record } }, TODAY)).toEqual([]);
    expect(insightsOf({ ...snapshot, insights: { d: { ...record, value: "otra cosa" } } }, TODAY)).toHaveLength(1);
    expect([changed(40, 50), changed(40, 65), changed("a", "b")]).toEqual([false, true, true]);
    expect(insightsOf({ ...snapshot, preferences: { me: { id: "me", detectPatterns: false } as Preferences } }, TODAY)).toEqual([]);
  });
});

describe("asistente", () => {
  const ASKED: [string, string, string | null][] = [["¿Cómo ha sido mi progreso este mes?", "progress", "mes"], ["¿Qué hábitos estoy manteniendo mejor?", "habits_kept", null], ["¿Qué tipo de tareas suelo posponer?", "postponed", null], ["¿En qué momento del día avanzo más?", "best_time", null], ["¿Estoy calculando bien el tiempo que necesito?", "estimates", null], ["¿Qué proyectos llevan más tiempo parados?", "quiet_projects", null], ["¿Qué ha cambiado en mis rutinas en los últimos tres meses?", "routines_change", "3-meses"], ["¿Qué puedo aprender de mis estadísticas?", "learn", null], ["¿Cómo puedo organizar mejor mi próxima semana?", "next_week", null]];
  it("entiende las nueve preguntas y nada más", () => {
    for (const [text, kind, period] of ASKED) expect(understandLocally({ text, today: TODAY, focus: null, tasks: [] }), text).toMatchObject({ asks_app: kind, asks_period: period, new_items: [], task_actions: [] });
    for (const text of ["Tengo que organizar mejor mi próxima semana de exámenes", "Posponer la cita del dentista", "Terminar el proyecto parado"]) expect(understandLocally({ text, today: TODAY, focus: null, tasks: [] }).asks_app, text).toBeNull();
  });
  it("sin datos lo reconoce, con datos dice el periodo y abre la vista", () => {
    for (const question of ANALYSIS_QUESTIONS) {
      const none = answer(question, null, emptySnapshot(), TODAY), some = answer(question, "mes", history(), TODAY);
      expect(none.text, question).toMatch(/no|aún/i); expect(none.text, question).not.toMatch(/NaN|undefined|Infinity/);
      expect(some.text, question).not.toMatch(/NaN|undefined|Infinity/); expect(some.href, question).toMatch(/^\/analisis\?vista=\w+&periodo=mes$/);
    }
    expect(answer("quiet_projects", null, history(), TODAY).text).toMatch(/«Mudanza» \(15 de diciembre\)/);
  });
  it("un comentario con una cifra inventada, un juicio o una causa no se enseña", () => {
    const totals = [{ name: "pasos", value: 1200 }, { name: "tareas", value: 4 }];
    expect(safeComment("Esos 1.200 pasos suman. Quizá te sirva repetir lo que te funcionó.", totals)).toMatch(/1\.200/);
    for (const text of ["Hiciste 5 tareas.", "Un 30 % más.", "Has hecho el doble.", "Tu racha va bien.", "Eres una persona inconstante.", "Te falta disciplina.", "Una. Dos frases. Y tres.", ""]) expect(safeComment(text, totals), text).toBeNull();
  });
});

describe("tono", () => {
  it("ningún texto calculado juzga, culpa ni busca causas", () => {
    const texts: string[] = Object.values(METRICS).flatMap((definition) => Object.values(definition));
    for (const snapshot of [emptySnapshot(), history(), ...Array.from({ length: 30 }, (_, seed) => chance(seed + 500))]) {
      texts.push(...ANALYSIS_QUESTIONS.map((question) => answer(question, null, snapshot, TODAY).text), ...(["semana", "mes", "3-meses"] as const).map((key) => summary(see(snapshot, key))));
      texts.push(...allInsights(snapshot, TODAY).flatMap((item) => [item.title, item.text, item.why, ...item.facts, item.idea?.text ?? ""]));
    }
    for (const text of texts) expect(text).not.toMatch(JUDGES);
  });
});

describe("exportar y guardar", () => {
  it("un nombre no puede convertirse en una fórmula", () => {
    expect(toCsv([["=SUMA(A1)", "+34", "-5", "@x", 'di "hola"; vale', 1.5, null]])).toBe("\uFEFF'=SUMA(A1);'+34;'-5;'@x;\"di \"\"hola\"\"; vale\";1,5;\r\n");
  });
  it("sin nombres, ninguno sale", () => {
    const csv = actionsCsv(see(history(), "3-meses"), { anonymous: true, treatments: true });
    expect(csv).not.toMatch(/Mudanza|Leer|Informe|Paso 1/); expect(csv.trim().split("\r\n")).toHaveLength(1 + 25);
  });
  it("las copias de las versiones 3 a 6 se leen, y lo nuevo va y vuelve", () => {
    const kept = { ...stored(TODAY, "saved:small"), key: "small", state: "saved" as const, title: "t", text: "x", facts: ["1"], from: TODAY, to: TODAY, value: "steps" }, snapshot = { ...history(), insights: { "saved:small": kept } };
    expect(readCopy(writeCopy(snapshot, NOW))!.insights).toEqual(snapshot.insights);
    for (const version of [3, 4, 5]) { const { insights: _none, ...old } = snapshot; void _none; expect(readCopy(JSON.stringify({ app: "nexto", version, data: old }))!.insights).toEqual({}); }
  });
});

describe("volumen", () => {
  it("dos años de historia se calculan en menos de un segundo", () => {
    const first = "2024-12-24", tasks = Array.from({ length: 3000 }, (_, index) => { const day = addDays(first, Math.floor((index * 729) / 3000)); return makeTask("x", (["Casa", "Trabajo"] as const)[index % 2]!, day, { status: "done", completedAt: at(day, 9 + (index % 11)), projectId: `p${index % 12}` }, [[day, 9], [day, 11], [day, 18]]); });
    const habits = Array.from({ length: 20 }, (_, index) => makeHabit(`h${index}`, { startDay: first })), logs = habits.flatMap((habit) => Array.from({ length: 365 }, (_, index) => log(habit, addDays(first, index * 2))));
    const snapshot = { ...withHabits(add(emptySnapshot(), ...tasks), habits, logs), projects: Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`p${index}`, project(`p${index}`, { id: `p${index}` })])) };
    const started = performance.now(), world = see(snapshot, "ano");
    figuresIn(snapshot, world.list); projectsView(world, "mes"); habits.forEach((habit) => habitView(habit, world)); calendar(world, "all"); byWeekday(world); allInsights(snapshot, TODAY);
    expect(performance.now() - started).toBeLessThan(process.env.CI ? 3000 : 1000);
  });
});
