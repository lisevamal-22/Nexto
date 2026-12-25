import { instantOf } from "./dates";

export interface CalendarEvent { id: string; title: string; day: string; start: string; minutes: number; /** How long before it rings. */ alarm: number }
const stamp = (iso: string) => iso.replace(/[-:]|\.\d{3}/g, "");
const escape = (text: string) => text.replace(/[\\;,]/g, (sign) => `\\${sign}`).replace(/\r?\n/g, "\\n");
/** Lines of 75 bytes at most, without cutting a letter in half. */
function fold(line: string): string {
  const encoder = new TextEncoder(), lines = [""];
  let size = 0;
  for (const letter of line) {
    const bytes = encoder.encode(letter).length;
    if (size + bytes > 74) { lines.push(""); size = 1; }
    lines[lines.length - 1] += letter; size += bytes;
  }
  return lines.join("\r\n ");
}
/** One event for the phone's own calendar, which can ring with everything closed. In UTC, so each calendar puts it in its zone. */
export function calendarFile({ id, title, day, start, minutes, alarm }: CalendarEvent, now: Date): string {
  const from = instantOf(day, start), to = new Date(Date.parse(from) + minutes * 60_000).toISOString();
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nexto//ES", "BEGIN:VEVENT", `UID:${id}@nexto`, `DTSTAMP:${stamp(now.toISOString())}`, `DTSTART:${stamp(from)}`, `DTEND:${stamp(to)}`, `SUMMARY:${escape(title)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(title)}`, `TRIGGER:-PT${alarm}M`, "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].map(fold).join("\r\n");
}
