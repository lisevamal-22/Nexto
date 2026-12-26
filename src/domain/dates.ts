/** The zone of everything recorded before the user chooses another one. */
export const DEFAULT_ZONE = "Europe/Madrid";
/** Spanish offers its own names for the same zone, so the check is asking for it. */
export function isZone(zone: unknown): zone is string { try { return typeof zone === "string" && !!zone && !!new Intl.DateTimeFormat("en", { timeZone: zone }); } catch { return false; } }

/**
 * How the user reads dates and times. There is one user per browser, so it is kept here and every date in the app goes
 * through this file. The store sets it whenever the preferences change.
 */
let spans: { zone: string; since: number }[] = [];
let look = { hour12: false, shortDates: false, weekFromSunday: false };
/** Grows whenever the zones change, for whoever keeps results worked out with them. */
export let zonesVersion = 0;
export function setZones(zones: { zone: string; since: string }[]): void {
  const next = zones.map(({ zone, since }) => ({ zone, since: Date.parse(since) })).sort((a, b) => a.since - b.since);
  if (JSON.stringify(next) === JSON.stringify(spans)) return;
  spans = next; zonesVersion++;
}
export function setFormats({ hour12, shortDates, weekFromSunday }: typeof look): void { look = { hour12, shortDates, weekFromSunday }; }
export const weekFromSunday = () => look.weekFromSunday;
/** An instant is always read with the zone that applied at that moment, so changing it never rewrites the past. */
export function zoneAt(instant: Date): string {
  if (!spans.length) return DEFAULT_ZONE;
  const at = instant.getTime();
  for (let index = spans.length - 1; index >= 0; index--) if (spans[index]!.since <= at) return spans[index]!.zone;
  return DEFAULT_ZONE;
}

/** Building a formatter costs far more than using it, and years of records need thousands: keep each one. */
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = locale + JSON.stringify(options);
  let known = formatters.get(key);
  if (!known) formatters.set(key, known = new Intl.DateTimeFormat(locale, options));
  return known;
}

const dayFormats = new Map<string, Intl.DateTimeFormat>(), wholeDays = new Map<string, number | null>();
const QUARTER = 900_000, DAY = 86_400_000;
function formatDay(at: number, timeZone: string): string {
  let known = dayFormats.get(timeZone);
  if (!known) dayFormats.set(timeZone, known = formatter("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }));
  return known.format(at);
}
/** How far the clock is from UTC at an instant, to the minute. */
function offsetAt(at: number, timeZone: string): number {
  const parts = Object.fromEntries(formatter("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!) - Math.floor(at / 60_000) * 60_000;
}
/**
 * Calendar date (yyyy-mm-dd) in the user's time zone. Years of records ask for it thousands of times when opening, and formatting is slow:
 * on a day when the clock does not change, it is a sum. On the two that it does, the formatter decides.
 */
export function dayOf(instant: Date, timeZone = zoneAt(instant)): string {
  const at = instant.getTime(), utc = Math.floor(at / DAY);
  // Before 1970 some zones were off by odd seconds, and a wrong date must fail as it always has.
  if (!(at > 0 && at < 4e12)) return formatDay(at, timeZone);
  const key = `${timeZone}${utc}`;
  let offset = wholeDays.get(key);
  if (offset === undefined) { const first = offsetAt(utc * DAY, timeZone), last = offsetAt((utc + 1) * DAY - 1, timeZone); wholeDays.set(key, offset = first === last && first % QUARTER === 0 ? first : null); }
  return offset === null ? formatDay(at, timeZone) : new Date(at + offset).toISOString().slice(0, 10);
}
export function hourOf(instant: Date, timeZone = zoneAt(instant)): number {
  return Number(formatter("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(instant));
}
/** Calendar arithmetic runs in UTC so daylight saving changes never shift a day. */
export function addDays(day: string, amount: number): string {
  return new Date(Date.parse(day) + amount * 86_400_000).toISOString().slice(0, 10);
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
export function instantAt(day: string, hour: number, timeZone?: string): string {
  return instantOf(day, toTime(hour * 60), timeZone);
}
/** The instant of a local day and time. In the hour that is skipped in spring, the moment right after. */
export function instantOf(day: string, time: string, timeZone?: string): string {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  let at = wanted;
  for (let round = 0; round < 3; round++) {
    const zone = timeZone ?? zoneAt(new Date(at)), here = new Date(at);
    const off = Date.parse(`${dayOf(here, zone)}T${timeOf(here, zone)}:00Z`) - wanted;
    if (!off) break;
    at -= off;
  }
  return new Date(at).toISOString();
}
const digits = (day: string) => `${day.slice(8)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
export function longDay(day: string): string {
  if (look.shortDates) return `${formatter("es-ES", { timeZone: "UTC", weekday: "long" }).format(new Date(`${day}T00:00:00Z`))}, ${digits(day)}`;
  return formatter("es-ES", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${day}T00:00:00Z`));
}
export function relativeDay(day: string, today: string): string {
  const diff = daysBetween(today, day);
  if (diff === 0) return "hoy";
  if (diff === 1) return "mañana";
  if (diff === -1) return "ayer";
  if (diff > 1 && diff < 7) return `el ${formatter("es-ES", { timeZone: "UTC", weekday: "long" }).format(new Date(`${day}T00:00:00Z`))}`;
  return `el ${shortDay(day)}`;
}
/** A stored time (HH:mm) as the user wants to read it. */
export function clock(time: string): string {
  if (!look.hour12 || !isTime(time)) return time;
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}:${time.slice(3)} ${hour < 12 ? "a. m." : "p. m."}`;
}
/** HH:mm in the user's time zone, to compare and to store. To show it, `clock`. */
export function timeOf(instant: Date, timeZone = zoneAt(instant)): string {
  return formatter("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);
}
export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
export const isTime = (value: unknown): value is string => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const mondays = new Map<string, string>();
/** Asked once for each record of years, and there are few days. */
export function mondayOf(day: string): string {
  let monday = mondays.get(day);
  if (!monday) { if (mondays.size > 20_000) mondays.clear(); mondays.set(day, monday = addDays(day, -((weekday(day) + 6) % 7))); }
  return monday;
}
export function addMonths(day: string, amount: number, monthDay = Number(day.slice(8))): string {
  const month = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + amount;
  const last = new Date(Date.UTC(Math.floor(month / 12), (month % 12) + 1, 0)).getUTCDate();
  return new Date(Date.UTC(Math.floor(month / 12), month % 12, Math.min(monthDay, last))).toISOString().slice(0, 10);
}
export const shortDay = (day: string) => look.shortDates ? digits(day) : formatter("es-ES", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${day}T00:00:00Z`));
export function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(" ");
}
/** "24 de diciembre, 18:30", for lists of what happened. */
export const momentText = (instant: Date) => `${shortDay(dayOf(instant))}, ${clock(timeOf(instant))}`;
/** Days in the order of a printed week. */
export const weekOrder = () => (look.weekFromSunday ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0]);
/** First day of the drawn week. For counts, `mondayOf`. */
export const weekStart = (day: string) => (look.weekFromSunday ? addDays(day, -weekday(day)) : mondayOf(day));
/** For the CSV: a form spreadsheets understand, or the one the user has chosen. */
export const writtenDay = (day: string) => (look.shortDates ? digits(day) : day);
const inUtc = (options: Intl.DateTimeFormatOptions) => (day: string) => formatter("es-ES", { timeZone: "UTC", ...options }).format(new Date(`${day}T00:00:00Z`));
export const monthText = inUtc({ month: "long", year: "numeric" });
export const shortMonth = inUtc({ month: "short" });
export const weekdayText = inUtc({ weekday: "long" });
/** "del 5 al 11 de enero". */
export const rangeText = (from: string, to: string) => `del ${from.slice(0, 7) === to.slice(0, 7) && !look.shortDates ? Number(from.slice(8)) : shortDay(from)} al ${shortDay(to)}`;
