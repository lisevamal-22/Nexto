"use client";
import { calendarFile, type CalendarEvent } from "@/domain/ics";
import { useApp } from "@/state/app-store";

export function ToCalendar({ event }: { event: CalendarEvent }) {
  const notify = useApp((state) => state.notify);
  return <button type="button" className="text-button" onClick={() => {
    const url = URL.createObjectURL(new Blob([calendarFile(event, new Date())], { type: "text/calendar" }));
    Object.assign(document.createElement("a"), { href: url, download: "nexto.ics" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify("Ábrelo con tu calendario. Es una copia: si aquí cambias la hora, allí no cambia.");
  }}>Llevar a mi calendario</button>;
}
