"use client";
import { calendarFile, type CalendarEvent } from "@/domain/ics";
import { useApp } from "@/state/app-store";
import { saveFile } from "./save-file";

export function ToCalendar({ event }: { event: CalendarEvent }) {
  const notify = useApp((state) => state.notify);
  return <button type="button" className="text-button" onClick={() => {
    saveFile(calendarFile(event, new Date()), "nexto.ics", "text/calendar");
    notify("Ábrelo con tu calendario. Es una copia: si aquí cambias la hora, allí no cambia.");
  }}>Llevar a mi calendario</button>;
}
