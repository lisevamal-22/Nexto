import { describe, expect, it } from "vitest";
import { readHabit } from "@/ai/habit-words";
import { readRepeat, understandLocally } from "@/ai/local-understanding";
import { currentDay, firstOccurrence, followingDay, nextOccurrence, repeatText } from "./calendar";
import { addDays } from "./dates";
import { ruleFromRepeat } from "./habit-actions";
import { isDue, isUsualDay, logId, nextDay, ruleOf, ruleText } from "./habits";
import { repeatFromRule } from "./converse-habits";
import type { Habit, HabitLog, HabitRule, Repeat } from "./types";

const habit = (rule: HabitRule, startDay = "2026-01-01") => ({ id: "h", name: "Lavarme el pelo", status: "active", startDay, plans: [{ from: startDay, rule, measure: null }], pauses: [] }) as unknown as Habit;
const logs = (...days: string[]) => days.map((day) => ({ id: logId("h", day), habitId: "h", day, state: "done", entries: [] }) as unknown as HabitLog);
/** Whoever does it each time it is proposed, except on the days that do not work out. */
function live(rule: HabitRule, from: string, days: number, missed: string[] = []) {
  const one = habit(rule, from), done: string[] = [];
  for (let ahead = 0; ahead < days; ahead++) { const day = addDays(from, ahead); if (isDue(one, logs(...done), day) && !missed.includes(day)) done.push(day); }
  return done;
}
// 2026-12-21 is a Monday.
const HAIR = ruleOf({ kind: "weekly", times: 3, on: [2, 4, 0], gap: 2 });

describe("lavarme el pelo: 3 veces, martes, jueves y domingo, un día sí y otro no", () => {
  it("se lee entero", () => expect(ruleText(HAIR)).toBe("3 veces por semana, mejor martes, jueves y domingo, un día sí y otro no"));
  it("sale en sus días, semana tras semana", () => expect(live(HAIR, "2026-12-21", 14)).toEqual(["2026-12-22", "2026-12-24", "2026-12-27", "2026-12-29", "2026-12-31", "2027-01-03"]));
  it("si el martes no sale, pasa al miércoles y lo demás se mueve respetando el descanso", () => expect(live(HAIR, "2026-12-21", 7, ["2026-12-22"])).toEqual(["2026-12-23", "2026-12-25", "2026-12-27"]));
  it("lo que no se hizo no pasa a la semana siguiente", () => expect(live(HAIR, "2026-12-21", 14, ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"])).toEqual(["2026-12-22", "2026-12-29", "2026-12-31", "2027-01-03"]));
  it("adelantarlo cuenta", () => { expect(isDue(habit(HAIR), logs("2026-12-21"), "2026-12-22")).toBe(false); expect(nextDay(habit(HAIR), logs("2026-12-21"), "2026-12-21")).toBe("2026-12-24"); });
  it("del jueves pasa al domingo", () => expect(nextDay(habit(HAIR), logs("2026-12-22", "2026-12-24"), "2026-12-24")).toBe("2026-12-27"));
  it("sabe cuál es su día", () => expect([isUsualDay(HAIR, "2026-12-22"), isUsualDay(HAIR, "2026-12-23")]).toEqual([true, false]));
});

describe("semanas y meses", () => {
  it.each<[string, HabitRule, string[]]>([
    ["una vez por semana, el martes", ruleOf({ kind: "weekly", times: 1, on: [2] }), ["2026-12-22", "2026-12-29", "2027-01-05", "2027-01-12"]],
    ["cada 2 semanas, el martes", ruleOf({ kind: "weeks", every: 2, on: [2] }), ["2026-12-22", "2027-01-05"]],
    ["un día sin decidir se puede mezclar con uno decidido", ruleOf({ kind: "weekly", times: 2, on: [0], gap: 3 }), ["2026-12-21", "2026-12-27", "2026-12-30", "2027-01-03", "2027-01-06", "2027-01-10", "2027-01-13", "2027-01-17"]],
  ])("%s", (_, rule, days) => expect(live(rule, "2026-12-21", 28)).toEqual(days));
  it("cada dos meses, hacia el día 31, también en meses cortos", () => expect(live(ruleOf({ kind: "months", every: 2, monthDay: 31 }), "2026-12-20", 200)).toEqual(["2026-12-31", "2027-02-28", "2027-04-30", "2027-06-30"]));
  it("hacerlo unos días antes no lo repite enseguida", () => expect(nextDay(habit(ruleOf({ kind: "months", every: 1, monthDay: 1 })), logs("2026-12-30"), "2026-12-30")).toBe("2027-02-01"));
  it("hacerlo tarde no mueve el resto", () => expect(nextDay(habit(ruleOf({ kind: "weeks", every: 2, on: [2] })), logs("2026-12-25"), "2026-12-25")).toBe("2027-01-05"));
  it.each<[HabitRule, string]>([
    [ruleOf({ kind: "weeks", every: 2, on: [6] }), "Cada 2 semanas, mejor sábado"], [ruleOf({ kind: "months", every: 1 }), "Una vez al mes"], [ruleOf({ kind: "months", every: 2, monthDay: 5 }), "Cada 2 meses, hacia el día 5"], [ruleOf({ kind: "weekly", times: 3 }), "3 veces por semana"],
  ])("se dice en claro", (rule, text) => expect(ruleText(rule)).toBe(text));
});

describe("escrito o dicho de seguido", () => {
  it.each<[string, string, string]>([
    ["lavarme el pelo 3 veces por semana, martes, jueves y domingo, un día sí y otro no", "Lavarme el pelo", "3 veces por semana, mejor martes, jueves y domingo, un día sí y otro no"],
    ["lavarme el pelo los martes, jueves y domingos, un día sí un día no", "Lavarme el pelo", "3 veces por semana, mejor martes, jueves y domingo, un día sí y otro no"],
    ["lavarme el pelo un día sí y otro no, martes, jueves y domingo", "Lavarme el pelo", "3 veces por semana, mejor martes, jueves y domingo, un día sí y otro no"],
    ["lavarme el pelo un día sí y otro no", "Lavarme el pelo", "Cada 2 días desde la última vez"],
    ["ir a yoga una vez a la semana, los martes", "Ir a yoga", "Una vez por semana, mejor martes"],
    ["cambiar las sábanas cada 2 semanas los sábados", "Cambiar las sábanas", "Cada 2 semanas, mejor sábado"],
    ["cortarme el pelo cada dos meses", "Cortarme el pelo", "Cada 2 meses"],
    ["revisar las cuentas una vez al mes, el día 5", "Revisar las cuentas", "Una vez al mes, hacia el día 5"],
    ["correr los martes y jueves", "Correr", "Los martes y jueves"],
    ["correr 3 veces por semana desde el lunes", "Correr", "3 veces por semana"],
  ])("%s", (said, name, rule) => { const read = readHabit(said); expect(read.rule && ruleText(read.rule)).toBe(rule); expect(read.name.replace(/ desde el lunes$/, "")).toBe(name); });
});

describe("contado al asistente", () => {
  it.each(["ay pues tengo que lavarme el pelo 3 veces por semana, los martes, jueves y domingos, un día sí y otro no", "necesito lavarme el pelo martes, jueves y domingo, 3 veces a la semana, un día sí un día no"])("%s", (text) => {
    const { habit_actions, new_items } = understandLocally({ text, today: "2026-12-24", focus: null, tasks: [] });
    expect(new_items).toEqual([]);
    expect(habit_actions.map(({ intent, name, frequency }) => [intent, name, frequency && ruleText(ruleOf(frequency))])).toEqual([["create", "Lavarme el pelo", "3 veces por semana, mejor martes, jueves y domingo, un día sí y otro no"]]);
  });
});

describe("tareas que vuelven", () => {
  const two: Repeat = { kind: "weekdays", days: [2], every: 1, monthDay: 1, each: 2 }, months: Repeat = { kind: "monthly", days: [], every: 1, monthDay: 5, each: 2 };
  it("cada dos semanas y cada dos meses, contando desde la suya", () => {
    expect(nextOccurrence(two, "2026-12-22")).toBe("2027-01-05");
    expect(nextOccurrence(months, "2026-12-05")).toBe("2027-02-05");
    expect(firstOccurrence(two, "2026-12-24")).toBe("2026-12-29");
    expect(currentDay(two, "2026-12-22", "2026-12-30")).toBe("2027-01-05");
    expect(followingDay(months, "2026-12-05", "2027-01-20")).toBe("2027-02-05");
    expect(followingDay(two, "2026-12-22", "2026-12-31")).toBe("2027-01-05");
  });
  it("se leen y se dicen", () => {
    expect(repeatText(readRepeat("cada 2 semanas el martes")!.repeat)).toBe("Cada 2 semanas, el martes");
    expect(repeatText(readRepeat("el dia 5 cada dos meses")!.repeat)).toBe("El día 5, cada 2 meses");
    expect(repeatText({ ...two, each: undefined })).toBe("Cada martes");
  });
  it("de tarea a hábito y al revés no se pierde nada", () => {
    expect(ruleText(ruleFromRepeat(two))).toBe("Cada 2 semanas, mejor martes");
    for (const rule of [ruleOf({ kind: "weeks", every: 2, on: [2] }), ruleOf({ kind: "months", every: 2, monthDay: 5 })]) expect(ruleText(ruleFromRepeat(repeatFromRule(rule)))).toBe(ruleText(rule));
  });
});
