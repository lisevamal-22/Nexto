import { addDays, addMonths, daysBetween, isDay, mondayOf, shortDay, weekday } from "../dates";
import type { Span } from "./facts";

export const PERIODS = [["semana", "Esta semana"], ["semana-pasada", "Semana pasada"], ["mes", "Este mes"], ["mes-pasado", "Mes pasado"], ["3-meses", "Últimos 3 meses"], ["6-meses", "Últimos 6 meses"], ["ano", "Este año"], ["fechas", "Elegir fechas"]] as const;
export type PeriodKey = (typeof PERIODS)[number][0];
export const isPeriod = (value: unknown): value is PeriodKey => PERIODS.some(([key]) => key === value);
export const DEFAULT_PERIOD: PeriodKey = "mes";

export interface Period extends Span {
  key: PeriodKey;
  /** "este mes", to go inside a sentence. */
  name: string;
  /** Still going on: it ends today, not where it will end. */
  open: boolean;
  days: number;
}

const NAMES: Record<PeriodKey, string> = { semana: "esta semana", "semana-pasada": "la semana pasada", mes: "este mes", "mes-pasado": "el mes pasado", "3-meses": "los últimos 3 meses", "6-meses": "los últimos 6 meses", ano: "este año", fechas: "esos días" };
const monthEnd = (day: string) => addDays(addMonths(`${day.slice(0, 7)}-01`, 1), -1);

/** Nothing reaches beyond today: days to come are not empty days. */
export function periodOf(key: PeriodKey, today: string, custom?: { from?: string | null; to?: string | null }): Period {
  const make = (from: string, to: string, open: boolean): Period => ({ key, name: NAMES[key], from, to, open, days: daysBetween(from, to) + 1 });
  switch (key) {
    case "semana": return make(mondayOf(today), today, weekday(today) !== 0);
    case "semana-pasada": return make(addDays(mondayOf(today), -7), addDays(mondayOf(today), -1), false);
    case "mes": return make(`${today.slice(0, 7)}-01`, today, today !== monthEnd(today));
    case "mes-pasado": { const from = addMonths(`${today.slice(0, 7)}-01`, -1); return make(from, monthEnd(from), false); }
    case "3-meses": return make(addDays(addMonths(today, -3), 1), today, false);
    case "6-meses": return make(addDays(addMonths(today, -6), 1), today, false);
    case "ano": return make(`${today.slice(0, 4)}-01-01`, today, today.slice(5) !== "12-31");
    case "fechas": {
      let from = isDay(custom?.from) ? custom.from : addDays(today, -29), to = isDay(custom?.to) ? custom.to : today;
      if (from > to) [from, to] = [to, from];
      if (to > today) to = today;
      if (from > today) from = today;
      return make(from, to, false);
    }
  }
}

const year = (day: string, other: string) => (day.slice(0, 4) === other.slice(0, 4) ? "" : ` de ${day.slice(0, 4)}`);
/** "del 1 al 24 de diciembre". The year only when it is not this one. */
export function spanText({ from, to }: Span, today: string): string {
  if (from === to) return `el ${shortDay(from)}${year(from, today)}`;
  const start = from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))}` : `${shortDay(from)}${year(from, to) || (from.slice(0, 4) === to.slice(0, 4) ? "" : year(from, today))}`;
  return `del ${start} al ${shortDay(to)}${year(to, today)}`;
}

/**
 * The stretch it can be compared with: the same number of days, so an unfinished week is never set against a whole one.
 * Null when part of it is from before the first record.
 */
export function before(period: Period, first: string | null): Span | null {
  let from: string;
  if (period.key === "semana" || period.key === "semana-pasada") from = addDays(period.from, -7);
  else if (period.key === "mes" && daysBetween(addMonths(period.from, -1), period.from) >= period.days) from = addMonths(period.from, -1);
  else if (period.key === "ano") from = addMonths(period.from, -12);
  else from = addDays(period.from, -period.days);
  const to = addDays(from, period.days - 1);
  return first && first <= from && to < period.from ? { from, to } : null;
}

export type Grain = "dia" | "semana" | "mes";
export const GRAINS: [Grain, string][] = [["dia", "Por días"], ["semana", "Por semanas"], ["mes", "Por meses"]];
export const grainsFor = (period: Period): Grain[] => GRAINS.map(([grain]) => grain).filter((grain) => (grain === "dia" ? period.days <= 62 : grain === "semana" ? period.days > 13 : period.days > 45));
export const grainOf = (period: Period): Grain => (period.days <= 35 ? "dia" : period.days <= 200 ? "semana" : "mes");
export interface Bucket extends Span { /** Cut by the start or the end of the period. */ cut: boolean }
export function buckets(period: Span, grain: Grain): Bucket[] {
  const list: Bucket[] = [];
  for (let day = period.from; day <= period.to;) {
    const start = grain === "dia" ? day : grain === "semana" ? mondayOf(day) : `${day.slice(0, 7)}-01`;
    const end = grain === "dia" ? day : grain === "semana" ? addDays(start, 6) : monthEnd(day);
    list.push({ from: day, to: end < period.to ? end : period.to, cut: start < period.from || end > period.to });
    day = addDays(end, 1);
  }
  return list;
}
export const daysOf = ({ from, to }: Span) => Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, index) => addDays(from, index));
