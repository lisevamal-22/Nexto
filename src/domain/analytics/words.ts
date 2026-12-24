import type { Category, Energy } from "../types";
export const plural = (count: number, one: string, many: string) => `${count.toLocaleString("es-ES")} ${count === 1 ? one : many}`;
export const join = (parts: string[]) => new Intl.ListFormat("es-ES").format(parts);
export const decimal = (value: number) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(value);
export const WEEKDAYS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const plainWeekday = (index: number) => (index < 5 ? WEEKDAYS[index]! : `${WEEKDAYS[index]}s`);
export const PART_NAMES = { morning: "Mañana", afternoon: "Tarde", evening: "Noche", night: "Madrugada" } as const;
export const PART_HOURS = { morning: "de 6 a 14 h", afternoon: "de 14 a 20 h", evening: "de 20 a 24 h", night: "de 0 a 6 h" } as const;
export const ENERGY_NAMES: Record<Energy, string> = { low: "Baja", medium: "Media", high: "Alta" };
export const GONE = "Algo que ya no tienes";
export const areaText = (category: Category | null) => category ?? "Sin área";
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
export const percent = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);
