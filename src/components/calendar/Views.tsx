"use client";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { entriesBetween, freeGaps, LOAD_TEXT, loadOf, monthDays, overlapping, progressDays, drawnWeek, type Entry, type Gap } from "@/domain/calendar";
import { addDays, clock, dayOf, duration, longDay, timeOf, toMinutes, toTime, weekdayText, weekOrder } from "@/domain/dates";
import { hoursOn } from "@/domain/preferences";
import { hrefOf } from "@/domain/settings";
import { capitalize } from "@/domain/text";
import { preferencesOf, useApp } from "@/state/app-store";
import { HabitsOfDay, WeekRoutines } from "../habits/HabitsOfDay";
import { NextMove } from "../NextMove";
import { EntryButton, KIND, useCalendar, useDrop } from "./Entry";

export const linkTo = (view: string, day: string) => `/calendario?vista=${view}&dia=${day}`;
function useEntries(from: string, to: string, now: Date) {
  const snapshot = useApp((state) => state.snapshot);
  const today = dayOf(now);
  return useMemo(() => {
    const byDay = new Map<string, Entry[]>();
    for (const entry of entriesBetween(snapshot, from, to, today)) if (!entry.habit || preferencesOf(snapshot).habitsInCalendar) byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry]);
    return byDay;
  }, [snapshot, from, to, today]);
}

type Row = { at: number; group: Entry[] } | { at: number; gap: Gap };
export function DayView({ day, now }: { day: string; now: Date }) {
  const { snapshot, moveBlock } = useApp();
  const { add } = useCalendar();
  const preferences = preferencesOf(snapshot), { habitsInCalendar, buffer, dayLoad } = preferences, { start: dayStart, end: dayEnd } = hoursOn(preferences, day);
  const entries = useEntries(day, day, now).get(day) ?? [];
  const today = dayOf(now), time = timeOf(now), isToday = day === today;
  const loose = entries.filter((entry) => entry.kind !== "deadline" && entry.start === null), deadlines = entries.filter((entry) => entry.kind === "deadline");
  // Free time that has already gone by is of no use to anyone.
  const next = toTime(Math.ceil(toMinutes(time) / 15) * 15);
  const from = isToday && time > dayStart ? next : dayStart;
  const gaps = day < today || from >= dayEnd ? [] : freeGaps(entries, from, dayEnd, buffer);
  const rows: Row[] = [...overlapping(entries).map((group) => ({ at: toMinutes(group[0]!.start!), group })), ...gaps.map((gap) => ({ at: toMinutes(gap.start), gap }))].sort((a, b) => a.at - b.at || ("gap" in a ? 1 : -1));
  const over = day >= today && loadOf(entries, dayStart, dayEnd, dayLoad) === "over";
  const spare = over ? entries.filter((entry) => entry.kind === "plan" && entry.block && !entry.task?.repeat && entry.open).sort((a, b) => b.minutes - a.minutes)[0] : undefined;
  return (
    <>
      {isToday && <NextMove quiet />}
      {over && <p className="item-ask">{dayLoad ? <>Hay más de las {duration(dayLoad)} que te gusta planificar.</> : <>Hay más de lo que cabe entre las {clock(dayStart)} y las {clock(dayEnd)}.</>} {spare ? <>Si quieres, mueve algo. <button type="button" className="text-button" onClick={() => moveBlock(spare.block!.id, { day: addDays(day, 1), start: spare.start })}>Pasar «{spare.title}» al día siguiente</button></> : "No pasa nada si algo se queda fuera."}</p>}
      {deadlines.length > 0 && <section className="day-band"><h2>{day < today ? "Era el límite de" : "Es el límite de"}</h2>{deadlines.map((entry) => <EntryButton key={entry.key} entry={entry} />)}</section>}
      <LooseBand day={day}>{loose.length > 0 && <section className="day-band"><h2>Sin hora</h2>{loose.map((entry) => <EntryButton key={entry.key} entry={entry} />)}</section>}</LooseBand>
      <section aria-labelledby="horas"><div className="section-head"><h2 id="horas">Con hora</h2><button type="button" className="button quiet" onClick={() => add({ day, start: null })}><Plus size={18} aria-hidden /> Añadir</button></div>
        {rows.length ? <ol className="agenda">{rows.map((row) => "gap" in row ? <GapRow key={`g${row.at}`} day={day} gap={row.gap} /> : (
          <li key={row.group[0]!.key} data-now={(isToday && row.group.some((entry) => time >= entry.start! && toMinutes(time) < toMinutes(entry.start!) + entry.minutes)) || undefined}><time>{clock(row.group[0]!.start!)}</time><div className="side">{row.group.map((entry) => <div key={entry.key} style={{ minHeight: `${Math.min(180, Math.max(56, entry.minutes * 0.9))}px` }}><EntryButton entry={entry} showTime={row.group.length > 1} /><small>{clock(entry.start!)} a {clock(toTime(toMinutes(entry.start!) + entry.minutes))}, {duration(entry.minutes)}</small></div>)}</div></li>))}</ol>
          : <p className="muted">{day < today ? "Ese día no quedó nada con hora." : "Nada con hora."}</p>}
        {gaps.length > 0 && <p className="hint">Cuento como libre de {clock(dayStart)} a {clock(dayEnd)}. <Link href={hrefOf("horas")}>Cambiar mi horario</Link></p>}</section>
      {habitsInCalendar && <HabitsOfDay day={day} now={now} />}
    </>
  );
}
function LooseBand({ day, children }: { day: string; children: React.ReactNode }) {
  return <div className="drop-band" {...useDrop(() => ({ day, start: null }))}>{children}</div>;
}
function GapRow({ day, gap }: { day: string; gap: Gap }) {
  const { add } = useCalendar();
  const drop = useDrop(() => ({ day, start: gap.start }));
  return <li className="gap" {...drop}><time>{clock(gap.start)}</time><button type="button" onClick={() => add({ day, start: gap.start })}>Libre, {duration(gap.minutes)}<Plus size={18} aria-hidden /><span className="sr-only">Poner algo a las {clock(gap.start)}</span></button></li>;
}

export function WeekView({ day, now }: { day: string; now: Date }) {
  const days = drawnWeek(day);
  const byDay = useEntries(days[0]!, days[6]!, now);
  return <ol className="week">{days.map((item) => <WeekDay key={item} day={item} today={dayOf(now)} entries={byDay.get(item) ?? []} />)}</ol>;
}
function WeekDay({ day, today, entries }: { day: string; today: string; entries: Entry[] }) {
  const preferences = preferencesOf(useApp((state) => state.snapshot)), { start: dayStart, end: dayEnd } = hoursOn(preferences, day);
  const { add } = useCalendar();
  const load = loadOf(entries, dayStart, dayEnd, preferences.dayLoad);
  return (
    <li data-today={day === today || undefined} {...useDrop((block) => ({ day, start: block.start }))}>
      <h2><Link href={linkTo("dia", day)}><span>{capitalize(weekdayText(day))}</span> <strong>{Number(day.slice(8))}</strong></Link></h2>
      <p className="load">{day < today ? "" : capitalize(LOAD_TEXT[load])}</p>
      {entries.map((entry) => <EntryButton key={entry.key} entry={entry} />)}
      <WeekRoutines day={day} today={today} />
      {day >= today && <button type="button" className="button quiet icon-only" aria-label={`Añadir algo el ${longDay(day)}`} onClick={() => add({ day, start: null })}><Plus size={18} aria-hidden /></button>}
    </li>
  );
}

export function MonthView({ day, now }: { day: string; now: Date }) {
  const snapshot = useApp((state) => state.snapshot);
  const days = monthDays(day), today = dayOf(now);
  const byDay = useEntries(days[0]!, days.at(-1)!, now);
  const advanced = useMemo(() => progressDays(snapshot), [snapshot]);
  return (
    <>
      <div className="month">{weekOrder().map((index) => "DLMXJVS"[index]!).map((letter) => <span key={letter} className="month-head" aria-hidden="true">{letter}</span>)}
        {days.map((item) => {
          const entries = (byDay.get(item) ?? []).filter((entry) => entry.task?.appointment || entry.kind === "deadline");
          const extra = entries.length - 2;
          const label = [longDay(item), ...entries.slice(0, 2).map((entry) => `${entry.task?.appointment ? KIND.appointment : KIND[entry.kind]}: ${entry.title}`), extra > 0 && `y ${extra} más`, advanced.has(item) && "avanzaste en algo"].filter(Boolean).join(", ");
          return (
            <Link key={item} href={linkTo("dia", item)} className="month-day" aria-current={item === today ? "date" : undefined} data-other={item.slice(0, 7) !== day.slice(0, 7) || undefined}>
              <span className="sr-only">{label}</span>
              <strong aria-hidden="true">{Number(item.slice(8))}{advanced.has(item) && <span className="mark" />}</strong>
              {entries.slice(0, 2).map((entry) => <span key={entry.key} aria-hidden="true" className={`dot-entry entry-${entry.kind}`}><span>{entry.title}</span></span>)}
              {extra > 0 && <small aria-hidden="true">y {extra} más</small>}
            </Link>);
        })}</div>
      <p className="legend"><span><i className="dot-entry entry-appointment" />Cita</span><span><i className="dot-entry entry-deadline" />Fecha límite</span><span><i className="dot-entry entry-forecast" />Cita prevista</span><span><i className="mark" />Avanzaste en algo</span></p>
    </>
  );
}
