import { describe, expect, it } from "vitest";
import { readCopy, writeCopy } from "@/data/backup";
import { perform, permissionOf, problemWith, versionOf, type Tools } from "./actions";
import { entriesBetween, loadOf, progressDays } from "./calendar";
import { applyChanges, canUndo, undoChange, type Changes } from "./changes";
import { addDays, dayOf } from "./dates";
import { buildHabit, buildRoutine, changeRoutineHabits, closeRoutine, countForYesterday, recordHabit } from "./habit-actions";
import { mergeMoves, rankHabits } from "./habit-moves";
import { activityOf, habitsToday, historyOf, isDue, isTreatment, logId, nextDay, paused, resumed, rhythmOf, routineDay, ruleOf, ruleText, weekOf, weekText, windowFor, withPlan } from "./habits";
import { rankTasks } from "./next-move";
import { withRelations } from "./relations";
import { noticesBetween, noticeText } from "./reminders";
import { pointsOf } from "./rewards";
import { emptySnapshot, type Action, type Habit, type HabitInput, type HabitRule, type Routine, type Snapshot } from "./types";
import { buildTask } from "./actions";

let count = 0;
const at = (iso: string): Tools => ({ id: () => `n${count++}`, now: new Date(iso), energy: "medium" });
const noon = (day: string) => at(`${day}T11:00:00Z`);
const START = "2026-01-05"; // lunes
const habit = (id: string, rule: HabitRule, over: Parameters<typeof buildHabit>[2] = {}): Habit => ({ ...buildHabit(id, rule, { startDay: START, ...over }, emptySnapshot(), noon(START)), id });
const routine = (id: string, habitIds: string[], over: Partial<Routine> = {}): Routine => ({ ...buildRoutine(id, { habitIds, ...over }, noon(START)), id });
const world = (habits: Habit[], routines: Routine[] = [], more: Partial<Snapshot> = {}): Snapshot => ({ ...emptySnapshot(), habits: Object.fromEntries(habits.map((item) => [item.id, item])), routines: Object.fromEntries(routines.map((item) => [item.id, item])), ...more });
const apply = (snapshot: Snapshot, changes: Changes) => applyChanges(snapshot, withRelations(snapshot, changes), { id: `c${count++}`, at: "", actor: "user", summary: "", why: "" });
const mark = (snapshot: Snapshot, id: string, day: string, input: HabitInput = { do: "done" }, tools = noon(day)) => { const changes = recordHabit(snapshot.habits[id]!, day, input, snapshot, tools); return changes ? apply(snapshot, changes) : { snapshot, entry: null }; };
const doneOn = (snapshot: Snapshot, id: string, ...days: string[]) => days.reduce((current, day) => mark(current, id, day).snapshot, snapshot);
const due = (snapshot: Snapshot, id: string, from: string, days: number) => Array.from({ length: days }, (_, index) => addDays(from, index)).filter((day) => isDue(snapshot.habits[id]!, historyOf(snapshot.habitLogs, id), day));
const next = (snapshot: Snapshot, id: string, today: string) => nextDay(snapshot.habits[id]!, historyOf(snapshot.habitLogs, id), today);
const week = (snapshot: Snapshot, id: string, day: string) => weekOf(snapshot.habits[id]!, historyOf(snapshot.habitLogs, id), day);

describe("cada cuánto toca", () => {
  it("1. lunes, miércoles y viernes dan exactamente esos días", () => {
    const snapshot = world([habit("h", ruleOf({ kind: "weekdays", days: [1, 3, 5] }))]);
    expect(due(snapshot, "h", START, 14)).toEqual(["2026-01-05", "2026-01-07", "2026-01-09", "2026-01-12", "2026-01-14", "2026-01-16"]);
    expect(next(doneOn(snapshot, "h", START), "h", START)).toBe("2026-01-07");
  });
  it("2. cada 2 días cuenta desde el día en que se hizo de verdad", () => {
    const snapshot = world([habit("h", ruleOf({ kind: "every", every: 2 }))]);
    expect(isDue(snapshot.habits.h!, [], START)).toBe(true);
    const done = doneOn(snapshot, "h", "2026-01-06");
    expect(next(done, "h", "2026-01-06")).toBe("2026-01-08");
    expect(due(done, "h", "2026-01-07", 3)).toEqual(["2026-01-08", "2026-01-09"]);
  });
  it("3. tres veces por semana: días distintos, y el lunes empieza de cero", () => {
    let snapshot = world([habit("h", ruleOf({ kind: "weekly", times: 3 }))]);
    snapshot = doneOn(snapshot, "h", "2026-01-05", "2026-01-05", "2026-01-08");
    expect(week(snapshot, "h", "2026-01-08")).toEqual({ done: 2, target: 3 });
    snapshot = doneOn(snapshot, "h", "2026-01-10");
    expect(isDue(snapshot.habits.h!, historyOf(snapshot.habitLogs, "h"), "2026-01-11")).toBe(false);
    expect(next(snapshot, "h", "2026-01-10")).toBe("2026-01-12");
    expect(week(snapshot, "h", "2026-01-12")).toEqual({ done: 0, target: 3 });
    // Doing it after reaching the number still counts, without a strange fraction.
    snapshot = doneOn(snapshot, "h", "2026-01-11");
    expect(weekText(week(snapshot, "h", "2026-01-11"))).toBe("4 veces esta semana");
  });
  it("4. aproximado: buen momento desde su ventana, y mucho después lo mismo", () => {
    const rule = windowFor(10);
    expect([rule.min, rule.max]).toEqual([7, 10]);
    const snapshot = doneOn(world([habit("h", rule)]), "h", START);
    expect(due(snapshot, "h", "2026-01-06", 7)).toEqual(["2026-01-12"]);
    expect(due(snapshot, "h", "2026-03-01", 2)).toHaveLength(2);
    expect(next(snapshot, "h", "2026-03-01")).toBe("2026-03-01");
  });
  it("11. tras una ausencia hay una sola vez, y ningún punto se pierde", () => {
    const before = doneOn(world([habit("a", ruleOf({ kind: "every", every: 2 })), habit("b", ruleOf({ kind: "weekdays", days: [1] }))]), "a", "2026-01-06");
    const later = new Date("2026-01-28T10:00:00Z");
    expect(habitsToday(before, later).open.map((item) => item.id)).toEqual(["a"]);
    expect(next(before, "b", "2026-01-28")).toBe("2026-02-02");
    expect(pointsOf(before.rewards)).toBe(10);
  });
  it("18. los cambios de hora, el año nuevo y el 29 de febrero no mueven nada", () => {
    const daily = world([habit("h", ruleOf({ kind: "every", every: 1 }))]);
    for (const day of ["2026-03-29", "2026-10-25", "2026-12-31", "2028-02-28", "2028-02-29"]) expect(next(doneOn(daily, "h", day), "h", day)).toBe(addDays(day, 1));
    expect(next(doneOn(daily, "h", "2028-02-28"), "h", "2028-02-28")).toBe("2028-02-29");
    expect(dayOf(new Date("2026-10-25T00:30:00Z"))).toBe("2026-10-25");
    expect(dayOf(new Date("2026-10-25T01:30:00Z"))).toBe("2026-10-25");
    // A week shared by two years, and by two months.
    const weekly = doneOn(world([habit("h", ruleOf({ kind: "weekly", times: 3 }))]), "h", "2026-12-28", "2026-12-31", "2027-01-02");
    expect(week(weekly, "h", "2027-01-03")).toEqual({ done: 3, target: 3 });
    expect(week(weekly, "h", "2027-01-04").done).toBe(0);
    const months = doneOn(world([habit("h", ruleOf({ kind: "weekly", times: 2 }))]), "h", "2026-09-30", "2026-10-02");
    expect(week(months, "h", "2026-10-04").done).toBe(2);
  });
  it("lo dice con palabras", () => {
    expect([ruleOf({ kind: "weekdays", days: [1, 3, 5] }), ruleOf({ kind: "weekdays", days: [1, 2, 3, 4, 5] }), ruleOf({ kind: "weekly", times: 1 }), ruleOf({ kind: "every", every: 3 }), windowFor(10)].map(ruleText))
      .toEqual(["Los lunes, miércoles y viernes", "De lunes a viernes", "Una vez por semana", "Cada 3 días desde la última vez", "Cada 7 a 10 días, más o menos"]);
  });
});

describe("cambiar de idea", () => {
  it("10. cambiar la frecuencia no toca las semanas pasadas, tampoco con dos reglas en la misma", () => {
    let snapshot = doneOn(world([habit("h", ruleOf({ kind: "weekly", times: 3 }))]), "h", "2026-01-05");
    snapshot = apply(snapshot, { habits: { h: withPlan(snapshot.habits.h!, { rule: ruleOf({ kind: "weekly", times: 2 }) }, "2026-01-14") } }).snapshot;
    expect(week(snapshot, "h", "2026-01-06").target).toBe(3);
    expect(week(snapshot, "h", "2026-01-15").target).toBe(2);
    const days = world([withPlan(habit("h", ruleOf({ kind: "weekdays", days: [1, 2] })), { rule: ruleOf({ kind: "weekdays", days: [1, 2, 4, 5] }) }, "2026-01-07")]);
    expect(due(days, "h", START, 7)).toEqual(["2026-01-05", "2026-01-06", "2026-01-08", "2026-01-09"]);
    expect(week(days, "h", START).target).toBe(4);
  });
  it("cambiar dos veces el mismo día deja una sola regla", () => {
    const twice = withPlan(withPlan(habit("h", ruleOf({ kind: "weekly" })), { rule: ruleOf({ kind: "weekly", times: 2 }) }, "2026-02-01"), { rule: ruleOf({ kind: "weekly", times: 1 }) }, "2026-02-01");
    expect(twice.plans.map((plan) => plan.rule.times)).toEqual([3, 1]);
  });
  it("9. pausado después de hacer una parte, deja de proponerse ese mismo día", () => {
    const half = mark(world([habit("h", ruleOf({ kind: "every" }), { measure: { target: 20, unit: "páginas" } })]), "h", START, { do: "add", amount: 5 }).snapshot;
    const now = noon(START).now, moves = (snapshot: Snapshot) => rankHabits({ snapshot, events: [], energy: "medium", now }).length;
    expect([habitsToday(half, now).open.length, moves(half)]).toEqual([1, 1]);
    const resting = { ...half, habits: { h: paused(half.habits.h!, START, "2026-01-20") } };
    expect([habitsToday(resting, now).open.length, moves(resting)]).toEqual([0, 0]);
  });
  it("9. en pausa no se espera nada, y al volver no se debe nada", () => {
    let snapshot = doneOn(world([habit("h", ruleOf({ kind: "every", every: 1 }))]), "h", "2026-01-05", "2026-01-06");
    snapshot = apply(snapshot, { habits: { h: paused(snapshot.habits.h!, "2026-01-07", "2026-01-20") } }).snapshot;
    expect(due(snapshot, "h", "2026-01-07", 14)).toEqual(["2026-01-20"]);
    expect(next(snapshot, "h", "2026-01-10")).toBe("2026-01-20");
    expect(historyOf(snapshot.habitLogs, "h")).toHaveLength(2);
    expect(pointsOf(snapshot.rewards)).toBe(20);
    const back = resumed(snapshot.habits.h!, "2026-01-10");
    expect(back.pauses).toEqual([{ from: "2026-01-07", to: "2026-01-10" }]);
    expect(resumed(paused(habit("x", ruleOf({ kind: "every" })), "2026-01-07", null), "2026-01-07").pauses).toEqual([]);
    expect(next(world([paused(habit("h", ruleOf({ kind: "weekly" })), "2026-01-07", null)]), "h", "2026-01-09")).toBeNull();
  });
});

describe("qué pasa cada día", () => {
  const pages = (over = {}) => habit("h", ruleOf({ kind: "every", every: 1 }), { measure: { target: 20, unit: "páginas" }, ...over });
  it("7. la versión mínima cuenta como hecho", () => {
    const { snapshot } = mark(world([habit("h", ruleOf({ kind: "every", every: 2 }), { versions: { min: "a", mid: "b", full: "c" } })]), "h", START, { do: "done", level: "min" });
    expect(snapshot.habitLogs[logId("h", START)]).toMatchObject({ state: "done", entries: [{ level: "min" }] });
    expect(pointsOf(snapshot.rewards)).toBe(10);
  });
  it("8. 5 de 20 es a medias; con 15 más, hecho; «con esto me vale» también lo cierra", () => {
    const five = mark(world([pages()]), "h", START, { do: "add", amount: 5 }).snapshot;
    expect(five.habitLogs[logId("h", START)]!.state).toBe("partial");
    expect(pointsOf(five.rewards)).toBe(5);
    expect(isDue(five.habits.h!, historyOf(five.habitLogs, "h"), addDays(START, 1))).toBe(true);
    expect(week(five, "h", START).done).toBe(0);
    const twenty = mark(five, "h", START, { do: "add", amount: 15 }).snapshot;
    expect(twenty.habitLogs[logId("h", START)]!.state).toBe("done");
    expect(pointsOf(twenty.rewards)).toBe(10);
    const enough = mark(five, "h", START, { do: "enough" }).snapshot;
    expect(enough.habitLogs[logId("h", START)]).toMatchObject({ state: "done", target: { target: 20 } });
    expect(enough.habitLogs[logId("h", START)]!.entries).toHaveLength(1);
  });
  it("«hoy no» no debe nada y mañana vuelve a estar", () => {
    const { snapshot } = mark(world([habit("h", ruleOf({ kind: "every", every: 3 }))]), "h", START, { do: "skip" });
    expect(habitsToday(snapshot, new Date(`${START}T18:00:00Z`)).open).toEqual([]);
    expect(next(snapshot, "h", START)).toBe("2026-01-06");
    expect(pointsOf(snapshot.rewards)).toBe(0);
  });
  it("repetir o corregir no da más puntos", () => {
    let snapshot = world([habit("h", ruleOf({ kind: "weekly" }))]);
    for (let turn = 0; turn < 5; turn++) snapshot = mark(mark(snapshot, "h", START).snapshot, "h", START, turn < 4 ? { do: "clear" } : { do: "done" }).snapshot;
    expect(pointsOf(snapshot.rewards)).toBe(10);
    expect(recordHabit(snapshot.habits.h!, START, { do: "done" }, snapshot, noon(START))).toBeNull();
  });
  it("16. apuntar ayer recalcula la fecha; de madrugada puede contar para ayer; el futuro no se apunta", () => {
    const snapshot = world([habit("h", ruleOf({ kind: "every", every: 2 }))]);
    const night = at("2026-01-07T23:30:00Z"); // 00:30 del día 8
    expect(dayOf(night.now)).toBe("2026-01-08");
    const today = mark(snapshot, "h", "2026-01-08", { do: "done" }, night).snapshot;
    expect(next(today, "h", "2026-01-08")).toBe("2026-01-10");
    const moved = apply(today, countForYesterday(today.habits.h!, today, night)!).snapshot;
    expect(Object.keys(moved.habitLogs)).toEqual(["h@2026-01-07"]);
    expect(next(moved, "h", "2026-01-08")).toBe("2026-01-09");
    expect(pointsOf(moved.rewards)).toBe(10);
    expect(recordHabit(snapshot.habits.h!, "2026-01-09", { do: "done" }, snapshot, night)).toBeNull();
  });
});

describe("rutinas", () => {
  const five = ["a", "b", "c", "d", "e"];
  const daily = ruleOf({ kind: "weekdays" });
  const morning = () => world(five.map((id) => habit(id, daily)), [routine("r", five)]);
  const progress = (snapshot: Snapshot, day = START, id = "r") => { const { done, total, percent } = routineDay(snapshot.routines[id]!, snapshot, day); return [done, total, percent]; };
  it("5. tres de cinco son 3 de 5, 60 %, y mañana siguen siéndolo aunque cambie la rutina", () => {
    let snapshot = ["a", "b", "c"].reduce((current, id) => mark(current, id, START).snapshot, morning());
    expect(progress(snapshot)).toEqual([3, 5, 60]);
    snapshot = apply(snapshot, closeRoutine(snapshot.routines.r!, START, snapshot, noon(START))).snapshot;
    expect(routineDay(snapshot.routines.r!, snapshot, START).closed).toBe(true);
    snapshot = apply(snapshot, changeRoutineHabits(snapshot.routines.r!, ["a", "b"], snapshot, noon("2026-01-06"))).snapshot;
    expect(progress(snapshot)).toEqual([3, 5, 60]);
    expect(progress(snapshot, "2026-01-06")).toEqual([0, 2, 0]);
  });
  it("6. la rutina completa suma una sola vez", () => {
    const snapshot = five.reduce((current, id) => mark(current, id, START).snapshot, morning());
    expect(pointsOf(snapshot.rewards)).toBe(65);
    expect(pointsOf(mark(mark(snapshot, "a", START, { do: "clear" }).snapshot, "a", START).snapshot.rewards)).toBe(65);
    expect(pointsOf(mark(snapshot, "a", START, { do: "clear" }).snapshot.rewards)).toBe(40);
  });
  it("lo que no toca queda fuera del total, y si se hace, cuenta; «hoy no» sigue dentro", () => {
    const some = world([habit("a", daily), habit("b", ruleOf({ kind: "weekdays", days: [2] })), habit("c", daily)], [routine("r", ["a", "b", "c"])]);
    expect(progress(some)).toEqual([0, 2, 0]);
    expect(progress(mark(some, "b", START).snapshot)).toEqual([1, 3, 33]);
    expect(progress(mark(some, "a", START, { do: "skip" }).snapshot)).toEqual([0, 2, 0]);
  });
  it("15. un hábito en dos rutinas es un solo registro que se ve en las dos", () => {
    const shared = world([habit("a", daily), habit("b", daily)], [routine("r", ["a", "b"]), routine("s", ["a"])]);
    const { snapshot } = mark(shared, "a", START);
    expect(Object.keys(snapshot.habitLogs)).toHaveLength(1);
    expect(progress(snapshot, START, "r")).toEqual([1, 2, 50]);
    expect(progress(snapshot, START, "s")).toEqual([1, 1, 100]);
    expect(pointsOf(snapshot.rewards)).toBe(10);
  });
  it("17. un solo deshacer devuelve registro, rutina, calendario y puntos", () => {
    const before = ["a", "b", "c", "d"].reduce((current, id) => mark(current, id, START).snapshot, morning());
    const last = mark(before, "e", START);
    expect(pointsOf(last.snapshot.rewards)).toBe(65);
    const back = undoChange(last.snapshot, last.entry!)!.snapshot;
    expect(back.habitLogs).toEqual(before.habitLogs);
    expect(back.rewards).toEqual(before.rewards);
    const alone = mark(morning(), "a", START);
    const clean = undoChange(alone.snapshot, alone.entry!)!.snapshot;
    expect([clean.habitLogs, clean.routineLogs, clean.rewards]).toEqual([{}, {}, {}]);
    expect(progressDays(clean).size).toBe(0);
  });
  it("deshacer el primero no borra el día de los demás", () => {
    const first = mark(morning(), "a", START);
    const all = ["b", "c", "d", "e"].reduce((current, id) => mark(current, id, START).snapshot, first.snapshot);
    const back = undoChange(all, first.entry!)!.snapshot;
    expect(progress(back)).toEqual([4, 5, 80]);
    expect(back.routineLogs[logId("r", START)]).toBeDefined();
    expect(pointsOf(back.rewards)).toBe(40);
  });
  it("borrar un hábito lo saca de las rutinas; borrar una rutina no toca sus hábitos ni los puntos", () => {
    const snapshot = five.reduce((current, id) => mark(current, id, START).snapshot, morning());
    const without = apply(snapshot, { habits: { a: null } }).snapshot;
    expect(without.routines.r!.habitIds).toEqual(["b", "c", "d", "e"]);
    expect(Object.keys(without.habitLogs)).toHaveLength(4);
    expect(without.routineLogs[logId("r", START)]!.habitIds).not.toContain("a");
    expect(pointsOf(without.rewards)).toBe(65);
    const gone = apply(snapshot, { routines: { r: null } }).snapshot;
    expect(Object.keys(gone.habits)).toHaveLength(5);
    expect(gone.routineLogs).toEqual({});
    expect(pointsOf(gone.rewards)).toBe(65);
  });
  it("no se puede deshacer la creación de un hábito que ya tiene historia", () => {
    const created = apply(emptySnapshot(), { habits: { h: habit("h", daily) } });
    expect(canUndo(created.snapshot, created.entry)).toBe(true);
    expect(canUndo(mark(created.snapshot, "h", START).snapshot, created.entry)).toBe(false);
  });
});

describe("reconocimientos", () => {
  it("diez veces, cuatro semanas y volver tras una pausa, sin puntos de más", () => {
    let snapshot = world([habit("h", ruleOf({ kind: "every", every: 1 }))]);
    snapshot = doneOn(snapshot, "h", ...Array.from({ length: 10 }, (_, index) => addDays(START, index * 3)));
    expect(snapshot.rewards["times:h:10"]).toMatchObject({ points: 0, amount: 10 });
    expect(snapshot.rewards["weeks:h:4"]).toBeDefined();
    expect(pointsOf(snapshot.rewards)).toBe(100);
    snapshot = doneOn(snapshot, "h", "2026-04-01");
    expect(snapshot.rewards["return:2026-04-01"]).toMatchObject({ points: 5 });
    expect(mark(snapshot, "h", "2026-04-01", { do: "clear" }).snapshot.rewards["times:h:10"]).toBeDefined();
  });
});

describe("permisos del asistente", () => {
  const snapshot = world([habit("h", ruleOf({ kind: "weekly" })), { ...habit("m", ruleOf({ kind: "every", every: 1 })), name: "Tomar la pastilla" }], [routine("r", ["h"])]);
  const now = new Date(`${START}T10:00:00Z`);
  const check = (action: Action) => permissionOf(action, snapshot);
  it("14. apuntar y crear es directo; cambiar, no", () => {
    expect(check({ type: "habit_log", habitId: "h", day: START, what: { do: "done" } })).toBe("direct");
    expect(check({ type: "habit", name: "Leer", rule: ruleOf({ kind: "weekly" }), measure: null, taskId: null })).toBe("direct");
    const changes: Action[] = [{ type: "habit_plan", habitId: "h", rule: ruleOf({ kind: "weekly", times: 7 }), measure: null }, { type: "habit_pause", habitId: "h", until: null }, { type: "habit_archive", habitId: "h" }, { type: "habit_remind", habitId: "h", time: "22:00" }, { type: "routine", name: "x", part: null, habits: [] }, { type: "routine_habits", routineId: "r", habits: [] }, { type: "habit", name: "Leer", rule: ruleOf({ kind: "weekly" }), measure: null, taskId: "t" }];
    expect(changes.map(check)).toEqual(changes.map(() => "confirm"));
  });
  it("un cambio posterior invalida la confirmación", () => {
    const action: Action = { type: "habit_archive", habitId: "h" };
    const rev = versionOf(action, snapshot);
    expect(versionOf(action, apply(snapshot, { habits: { h: { ...snapshot.habits.h!, notes: "x" } } }).snapshot)).not.toBe(rev);
  });
  it("con la medicación solo apunta y recuerda", () => {
    expect(isTreatment("Beber agua")).toBe(false);
    expect(problemWith({ type: "habit_log", habitId: "m", day: START, what: { do: "done" } }, snapshot, now)).toBeNull();
    expect(problemWith({ type: "habit_remind", habitId: "m", time: "09:00" }, snapshot, now)).toBeNull();
    for (const action of [{ type: "habit_plan", habitId: "m", rule: ruleOf({ kind: "weekly" }), measure: null }, { type: "habit_versions", habitId: "m", versions: { min: "a", mid: "b", full: "c" } }, { type: "habit_archive", habitId: "m" }] as Action[]) expect(problemWith(action, snapshot, now)).toMatch(/salud/);
  });
  it("convertir una tarea en hábito conserva las veces, sin puntos retroactivos", () => {
    const tools = noon("2026-01-20");
    const task = buildTask("Regar las plantas", "Casa", { id: "t", repeat: { kind: "every", days: [], every: 3, monthDay: 1 } }, tools);
    const done = buildTask("Regar las plantas", "Casa", { id: "t0", status: "done", completedAt: "2026-01-15T10:00:00Z" }, tools);
    const start = { ...emptySnapshot(), tasks: { t: task, t0: done } };
    const { snapshot: after } = apply(start, perform({ type: "habit", name: task.title, rule: ruleOf({ kind: "every", every: 3 }), measure: null, taskId: "t" }, start, tools).changes);
    const [made] = Object.values(after.habits);
    expect(after.tasks.t!.status).toBe("archived");
    expect(historyOf(after.habitLogs, made!.id).map((log) => log.day)).toEqual(["2026-01-15"]);
    expect(nextDay(made!, historyOf(after.habitLogs, made!.id), "2026-01-16")).toBe("2026-01-18");
    expect(pointsOf(after.rewards)).toBe(0);
    expect(activityOf(after)).toEqual([]);
  });
});

describe("siguiente paso", () => {
  const now = new Date("2026-01-07T08:00:00Z");
  const rank = (snapshot: Snapshot, energy: "low" | "medium" = "medium") => mergeMoves(rankTasks({ ...snapshot, events: [], energy, now }), rankHabits({ snapshot, events: [], energy, now }), now);
  it("propone lo que toca, en mínimo si hay poca energía, y nunca lo ya hecho", () => {
    const snapshot = world([habit("h", ruleOf({ kind: "weekly" }), { versions: { min: "Lee una página", mid: "b", full: "c" } }), { ...habit("p", ruleOf({ kind: "weekly" })), pauses: [{ from: START, to: null }] }]);
    expect(rank(snapshot).map((move) => move.id)).toEqual(["h"]);
    expect(rank(snapshot, "low")[0]).toMatchObject({ title: "Lee una página", level: "min" });
    expect(rank(doneOn(snapshot, "h", "2026-01-07"))).toEqual([]);
  });
  it("una fecha cercana va siempre antes que un hábito", () => {
    const snapshot = world([habit("h", ruleOf({ kind: "weekly" }), { versions: { min: "x", mid: "b", full: "c" } })], [routine("r", ["h"])]);
    snapshot.tasks.t = buildTask("Escribir el informe", "Trabajo", { id: "t", deadline: "2026-01-10", deadlineConfirmed: true, energy: "high", startDifficulty: 3 }, noon(START));
    expect(rank(snapshot, "low")[0]!.id).toBe("t");
  });
  it("la rutina se ofrece en su momento, por su siguiente hábito", () => {
    const snapshot = world([habit("a", ruleOf({ kind: "weekdays" })), habit("b", ruleOf({ kind: "weekdays" }))], [routine("r", ["a", "b"], { part: "morning" })]);
    expect(rank(doneOn(snapshot, "a", "2026-01-07"))[0]).toMatchObject({ id: "r", habit: { id: "b" } });
    expect(rankHabits({ snapshot, events: [], energy: "medium", now: new Date("2026-01-07T19:30:00Z") })).toEqual([]);
  });
});

describe("calendario", () => {
  it("19. un hábito no llena el día; un rato reservado, sí", () => {
    const snapshot = world([habit("h", ruleOf({ kind: "weekdays" }), { time: "20:00" })]);
    expect(entriesBetween(snapshot, START, START, START)).toEqual([]);
    snapshot.blocks.b = { id: "b", rev: "", createdAt: "", example: false, taskId: null, habitId: "h", day: START, start: "20:00", minutes: 300 };
    const entries = entriesBetween(snapshot, START, START, START);
    expect(entries).toMatchObject([{ title: "H", open: true, task: null }]);
    expect(loadOf(entries, "09:00", "21:00")).toBe("balanced");
    expect(entriesBetween(mark(snapshot, "h", START).snapshot, START, START, START)[0]!.open).toBe(false);
    expect(withRelations(snapshot, { habits: { h: null } }).blocks).toEqual({ b: null });
  });
});

describe("avisos", () => {
  const base = world([habit("h", ruleOf({ kind: "weekdays" }), { reminder: { time: "10:00", days: null } })]);
  base.habits.h!.name = "Leer cinco minutos";
  const time = (clock: string) => new Date(`${START}T${clock}:00+01:00`);
  it("20. una vez, solo con la app abierta y si sigue teniendo sentido", () => {
    expect(noticesBetween(base, time("09:59"), time("10:00"), new Set()).map((notice) => notice.text)).toEqual(["¿Te apetece leer cinco minutos?"]);
    expect(noticesBetween(base, time("09:59"), time("10:00"), new Set(["h"]))).toEqual([]);
    expect(noticesBetween(base, time("10:30"), time("10:31"), new Set())).toEqual([]);
    expect(noticesBetween(doneOn(base, "h", START), time("09:59"), time("10:00"), new Set())).toEqual([]);
    expect(noticesBetween(world([paused(base.habits.h!, START, null)]), time("09:59"), time("10:00"), new Set())).toEqual([]);
  });
  it("aplazado vuelve una vez, y varios juntos son un solo texto", () => {
    const snoozed = { h: time("10:10").toISOString() };
    expect(noticesBetween(base, time("10:09"), time("10:10"), new Set(["h"]), snoozed)).toHaveLength(1);
    expect(noticesBetween(base, time("10:10"), time("10:11"), new Set(["h"]), snoozed)).toEqual([]);
    expect(noticeText([{ id: "a", kind: "habit", name: "Leer", text: "", treatment: false }, { id: "b", kind: "habit", name: "Yoga", text: "", treatment: false }])).toBe("Es buen momento para «Leer» y «Yoga».");
  });
});

describe("mi ritmo", () => {
  it("observa con 14 días y 10 registros, y ofrece bajar la frecuencia, nunca subirla", () => {
    const every = (step: number, times: number, rule: HabitRule) => { const snapshot = doneOn(world([habit("h", rule)]), "h", ...Array.from({ length: times }, (_, index) => addDays(START, index * step))); return rhythmOf(snapshot.habits.h!, historyOf(snapshot.habitLogs, "h"), addDays(START, step * times)); };
    const slow = every(3, 10, ruleOf({ kind: "every", every: 2 }));
    expect(slow).toMatchObject({ total: 10, interval: 3, ready: true, offer: { every: 3 } });
    expect(every(3, 9, ruleOf({ kind: "every", every: 2 })).ready).toBe(false);
    expect(every(2, 10, ruleOf({ kind: "every", every: 4 })).offer).toBeNull();
    expect(every(7, 10, ruleOf({ kind: "weekly", times: 3 })).offer).toMatchObject({ times: 1 });
  });
});

describe("guardar y volumen", () => {
  it("21. una copia devuelve lo mismo, y las de la versión 3 siguen sirviendo", () => {
    const snapshot = ["a", "b"].reduce((current, id) => mark(current, id, START).snapshot, world([habit("a", ruleOf({ kind: "weekly" })), habit("b", windowFor(10), { measure: { target: 2, unit: "veces" } })], [routine("r", ["a", "b"])]));
    expect(readCopy(writeCopy(snapshot, new Date()))).toEqual(snapshot);
    const { habits, habitLogs, routines, routineLogs, rewards, ...old } = emptySnapshot();
    expect([habits, habitLogs, routines, routineLogs, rewards]).toHaveLength(5);
    expect(readCopy(JSON.stringify({ app: "nexto", version: 3, data: old }))).toEqual(emptySnapshot());
  });
  it("22. con 40 hábitos y dos años, apuntar algo sigue siendo inmediato", () => {
    const habits = Array.from({ length: 40 }, (_, index) => habit(`h${index}`, ruleOf({ kind: "every", every: 1 })));
    const snapshot = world(habits, [routine("r", habits.slice(0, 8).map((item) => item.id))]);
    for (const item of habits) for (let back = 0; back < 730; back++) { const day = addDays("2027-12-31", -back); snapshot.habitLogs[logId(item.id, day)] = { id: logId(item.id, day), rev: "", createdAt: "", example: false, habitId: item.id, day, state: "done", entries: [{ at: `${day}T10:00:00Z`, amount: null, level: null, energy: "medium" }], target: null }; }
    const start = performance.now();
    const { snapshot: after } = mark(snapshot, "h3", "2028-01-01");
    habitsToday(after, new Date("2028-01-01T10:00:00Z"));
    const took = performance.now() - start;
    console.log(`apuntar con ${Object.keys(snapshot.habitLogs).length} registros: ${Math.round(took)} ms`);
    expect(took).toBeLessThan(1500);
  });
});
