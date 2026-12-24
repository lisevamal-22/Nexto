import { expect, it } from "vitest";
import { ruleText } from "@/domain/habits";
import { plain, sharedRoots } from "@/domain/text";
import { readFrequency, readHabit, readPastDay, readUntil } from "./habit-words";

const said = (text: string) => { const { name, rule, measure, time } = readHabit(text); return [name, rule && ruleText(rule), measure && `${measure.target} ${measure.unit}`, time]; };
it("entiende una línea", () => {
  expect(said("leer 3 veces por semana")).toEqual(["Leer", "3 veces por semana", null, null]);
  expect(said("Quiero estudiar inglés tres veces por semana")).toEqual(["Estudiar inglés", "3 veces por semana", null, null]);
  expect(said("Leer 20 páginas cada noche")).toEqual(["Leer", "Cada día", "20 páginas", null]);
  expect(said("caminar media hora los lunes, miércoles y viernes")[1]).toBe("Los lunes, miércoles y viernes");
  expect(said("yoga cada 2 días a las 19:30")).toEqual(["Yoga", "Cada 2 días desde la última vez", null, "19:30"]);
  expect(said("Lavarme el pelo una vez cada diez días")).toEqual(["Lavarme el pelo", "Cada 7 a 10 días, más o menos", null, null]);
  expect(said("meditar 10 minutos de lunes a viernes")).toEqual(["Meditar", "De lunes a viernes", "10 minutos", null]);
  expect(said("beber agua")).toEqual(["Beber agua", null, null, null]);
  expect(said("Llamar a mi hermana dos veces al mes")[1]).toBe("Cada 11 a 15 días, más o menos");
  expect(said("correr un día sí y otro no")[1]).toBe("Cada 2 días desde la última vez");
});
it("no ve una frecuencia donde no la hay", () => {
  for (const text of ["el lunes tengo dentista", "comprar 3 panes", "esta semana leo", "llamar mañana"]) expect(readFrequency(plain(text))).toBeNull();
});
it("sitúa ayer y hasta cuándo", () => {
  expect(readPastDay("ayer me lave el pelo", "2026-12-24")).toBe("2026-12-23");
  expect(readPastDay("el lunes corri", "2026-12-24")).toBe("2026-12-21");
  expect(readUntil("pausa el gimnasio hasta enero", "2026-12-24")).toBe("2027-01-01");
  expect(readUntil("pausa el yoga dos semanas", "2026-12-24")).toBe("2027-01-07");
  expect(readUntil("pausa el yoga", "2026-12-24")).toBeNull();
});
it("reconoce un hábito se conjugue como se conjugue", () => {
  expect(sharedRoots("Hoy he leído 10 páginas", "Leer")).toBe(1);
  expect(sharedRoots("ayer me lavé el pelo", "Lavarme el pelo")).toBe(2);
  expect(sharedRoots("he salido a caminar", "Caminar")).toBe(1);
  expect(sharedRoots("ya he hecho la compra", "Hacer yoga")).toBe(0);
  expect(sharedRoots("leí un rato", "Leer")).toBe(1);
});
