export const TIME_ZONE = "Europe/Madrid";

/** Building a formatter costs far more than using it, and years of records need thousands: keep each one. */
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(options);
  let known = formatters.get(key);
  if (!known) formatters.set(key, known = new Intl.DateTimeFormat(locale, options));
  return known;
}

/** Calendar date (yyyy-mm-dd) in the user's time zone. */
export function dayOf(instant: Date, timeZone = TIME_ZONE): string {
  return formatter("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}
export function hourOf(instant: Date, timeZone = TIME_ZONE): number {
  return Number(formatter("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(instant));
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
  return formatter("es-ES", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day}T00:00:00Z`));
}
export function relativeDay(day: string, today: string): string {
  const diff = daysBetween(today, day);
  if (diff === 0) return "hoy";
  if (diff === 1) return "mañana";
  if (diff === -1) return "ayer";
  if (diff > 1 && diff < 7) return `el ${formatter("es-ES", { timeZone: "UTC", weekday: "long" }).format(new Date(`${day}T00:00:00Z`))}`;
  return `el ${formatter("es-ES", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${day}T00:00:00Z`))}`;
}
/** HH:mm in the user's time zone. */
export function timeOf(instant: Date, timeZone = TIME_ZONE): string {
  return formatter("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);
}
export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
export const isTime = (value: unknown): value is string => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const mondayOf = (day: string) => addDays(day, -((weekday(day) + 6) % 7));
export function addMonths(day: string, amount: number, monthDay = Number(day.slice(8))): string {
  const month = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + amount;
  const last = new Date(Date.UTC(Math.floor(month / 12), (month % 12) + 1, 0)).getUTCDate();
  return new Date(Date.UTC(Math.floor(month / 12), month % 12, Math.min(monthDay, last))).toISOString().slice(0, 10);
}
export const shortDay = (day: string) => formatter("es-ES", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${day}T00:00:00Z`));
export function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(" ");
}
