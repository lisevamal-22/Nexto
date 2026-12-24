"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CalendarDialogs } from "@/components/calendar/Entry";
import { DayView, linkTo, MonthView, WeekView } from "@/components/calendar/Views";
import { useNow } from "@/components/useNow";
import { weekDays } from "@/domain/calendar";
import { addDays, addMonths, dayOf, isDay, longDay, shortDay } from "@/domain/dates";
import { capitalize } from "@/domain/text";

const VIEWS = [["dia", "Día"], ["semana", "Semana"], ["mes", "Mes"]] as const;
const month = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });

function Calendar() {
  const params = useSearchParams();
  const now = useNow();
  const today = dayOf(now);
  // A narrow screen reads one day at a time.
  const [usual] = useState(() => (matchMedia("(max-width: 760px)").matches ? "dia" : "semana"));
  const view = VIEWS.find(([name]) => name === params.get("vista"))?.[0] ?? usual;
  const asked = params.get("dia");
  const day = isDay(asked) && asked > "2000" && asked < "2100" ? asked : today;
  const step = (by: 1 | -1) => (view === "dia" ? addDays(day, by) : view === "semana" ? addDays(day, 7 * by) : addMonths(day, by));
  const week = weekDays(day);
  const title = view === "dia" ? capitalize(longDay(day)) : view === "semana" ? `Del ${week[0]!.slice(0, 7) === week[6]!.slice(0, 7) ? Number(week[0]!.slice(8)) : shortDay(week[0]!)} al ${shortDay(week[6]!)}` : capitalize(month.format(new Date(day)));
  const name = { dia: "Día", semana: "Semana", mes: "Mes" }[view];
  return (
    <div className={`page calendar calendar-${view}`}>
      <h1>{title}</h1>
      <div className="calendar-bar">
        <nav className="views" aria-label="Vistas del calendario">{VIEWS.map(([key, label]) => <Link key={key} href={linkTo(key, day)} aria-current={key === view ? "page" : undefined}>{label}</Link>)}</nav>
        <div className="steps-nav"><Link className="button quiet icon-only" href={linkTo(view, step(-1))} aria-label={`${name} anterior`}><ChevronLeft size={20} aria-hidden /></Link><Link className="button quiet" href={linkTo(view, today)}>Hoy</Link><Link className="button quiet icon-only" href={linkTo(view, step(1))} aria-label={`${name} siguiente`}><ChevronRight size={20} aria-hidden /></Link></div>
      </div>
      <CalendarDialogs>{view === "dia" ? <DayView day={day} now={now} /> : view === "semana" ? <WeekView day={day} now={now} /> : <MonthView day={day} now={now} />}</CalendarDialogs>
    </div>
  );
}
export default function Page() { return <Suspense><Calendar /></Suspense>; }
