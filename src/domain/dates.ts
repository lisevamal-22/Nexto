export const TIME_ZONE = "Europe/Madrid";

/** Calendar date (yyyy-mm-dd) in the user's time zone. */
export function dayOf(instant: Date, timeZone = TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}
export function hourOf(instant: Date, timeZone = TIME_ZONE): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(instant));
}
/** Calendar arithmetic runs in UTC so daylight saving changes never shift a day. */
export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
/** 0 = Sunday. */
export function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}
export function nextWeekday(from: string, target: number): string {
  return addDays(from, (target - weekday(from) + 7) % 7 || 7);
}
/** The instant when it is `hour`:00 on `day` in the user's time zone. */
export function instantAt(day: string, hour: number, timeZone = TIME_ZONE): string {
  const guess = new Date(`${day}T${String(hour).padStart(2, "0")}:00:00Z`);
  const offset = hourOf(guess, timeZone) - hour;
  return new Date(guess.getTime() - (((offset + 36) % 24) - 12) * 3_600_000).toISOString();
}
export function longDay(day: string): string {
  return new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day}T00:00:00Z`));
}
export function relativeDay(day: string, today: string): string {
  const diff = daysBetween(today, day);
  if (diff === 0) return "hoy";
  if (diff === 1) return "mañana";
  if (diff > 1 && diff < 7) return `el ${new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "long" }).format(new Date(`${day}T00:00:00Z`))}`;
  return `el ${new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${day}T00:00:00Z`))}`;
}
