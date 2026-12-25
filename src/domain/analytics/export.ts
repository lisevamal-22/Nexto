import { clock, writtenDay, timeOf } from "../dates";
import { covered } from "./time";
import { within } from "./facts";
import type { World } from "./metrics";
import { daysOf } from "./periods";
import { ENERGY_NAMES, GONE } from "./words";

export interface Choices { /** Leave the names out. */ anonymous: boolean; treatments: boolean }
export const DEFAULT_CHOICES: Choices = { anonymous: false, treatments: false };
/** The same world without what the user prefers to leave out. */
export const shared = (world: World, { treatments }: Choices): World => (treatments ? world : { ...world, list: world.list.filter((fact) => !fact.treatment) });

/** A spreadsheet runs what starts with these signs as a formula. */
const safe = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
const cell = (value: string | number | null) => { if (value === null) return ""; if (typeof value === "number") return String(value).replace(".", ","); const text = safe(value); return /[;"\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; };
/** Semicolons and a mark at the start: what Excel expects in Spanish. */
export const toCsv = (rows: (string | number | null)[][]) => `\uFEFF${rows.map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`;

const KIND = { step: "Paso", task: "Tarea", habit: "Hábito" } as const;
/** One row for each thing done. */
export function actionsCsv(given: World, choices: Choices): string {
  const world = shared(given, choices), name = (text: string | null) => (choices.anonymous ? "" : text ?? GONE);
  return toCsv([["Día", "Hora", "Tipo", "Hecho", "Nombre", "Tarea", "Área", "Proyecto", "Minutos medidos", "Energía declarada"], ...world.list.map((fact) => [
    writtenDay(fact.day), fact.at ? clock(timeOf(new Date(fact.at))) : null, KIND[fact.kind], fact.half ? "A medias" : "Entero", name(fact.title), fact.kind === "step" ? name(fact.of) : null, fact.category,
    fact.projectId ? name(world.snapshot.projects[fact.projectId]?.name ?? null) : null, fact.minutes, fact.energy ? ENERGY_NAMES[fact.energy] : null])]);
}
/** One row for each day since there is data. */
export function daysCsv(given: World, choices: Choices): string {
  const world = shared(given, choices), rows = new Map(world.facts.first ? daysOf(covered(world)).map((day) => [day, { step: 0, task: 0, habit: 0, half: 0 }]) : []);
  for (const fact of world.list) { const row = rows.get(fact.day); if (row) { if (fact.half) row.half++; else row[fact.kind]++; } }
  const minutes = new Map<string, number>();
  for (const item of world.facts.timed) if (within(item.day, world.period)) minutes.set(item.day, (minutes.get(item.day) ?? 0) + item.minutes);
  return toCsv([["Día", "Tareas terminadas", "Pasos dados", "Veces con hábitos", "A medias", "Minutos medidos"], ...[...rows].map(([day, row]) => [day, row.task, row.step, row.habit, row.half, minutes.get(day) ?? null])]);
}
