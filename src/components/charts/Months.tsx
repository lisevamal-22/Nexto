"use client";
import { useState } from "react";
import { intensity, LEVELS_TEXT, type Month } from "@/domain/analytics/time";
import { longDay, weekday } from "@/domain/dates";
import { plural } from "@/domain/analytics/words";

const name = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });
const said = ({ day, count, unknown }: Month["days"][number]) => `${longDay(day)}: ${unknown ? "sin datos" : count ? plural(count, "avance", "avances") : "nada apuntado"}`;

/** One small calendar per month. A day with nothing is just paper. */
export function Months({ months, chosen, onChoose, still }: { months: Month[]; chosen?: string | null; onChoose?: (day: string) => void; still?: boolean }) {
  const days = months.flatMap((month) => month.days), [stop, setStop] = useState(days.at(-1)?.day ?? "");
  const home = days.some(({ day }) => day === stop) ? stop : days.at(-1)?.day;
  return (
    <div className="chart months-chart">
      <ul className="legend" aria-hidden="true">{LEVELS_TEXT.map((text, level) => <li key={text}><span className="swatch day-swatch" data-level={level} />{text}</li>)}</ul>
      <div className="months" data-many={months.length > 3 || undefined}>{months.map((month) => (
        <div key={month.key} className="mini-month"><h3>{name.format(new Date(`${month.key}-01T00:00:00Z`)).replace(/^./, (letter) => letter.toUpperCase())}</h3>
          <div className="month-week" aria-hidden="true">{["L", "M", "X", "J", "V", "S", "D"].map((letter) => <span key={letter}>{letter}</span>)}</div>
          <div className="month-days" role={still ? "img" : "group"} aria-label={`${month.key}: ${plural(month.days.reduce((sum, { count }) => sum + count, 0), "avance", "avances")}`}
            onKeyDown={(event) => {
              const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[event.key], at = days.findIndex(({ day }) => day === home), next = by && days[at + by]?.day;
              if (!by) return; event.preventDefault();
              if (next) { setStop(next); event.currentTarget.closest(".months")!.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus(); }
            }}>
            {month.days.map((item, index) => { const style = index ? undefined : { gridColumnStart: ((weekday(item.day) + 6) % 7) + 1 }, shared = { "data-level": intensity(item.count), "data-unknown": item.unknown || undefined, style };
              return still || !onChoose ? <span key={item.day} {...shared}>{Number(item.day.slice(8))}</span> : <button key={item.day} type="button" {...shared} data-day={item.day} tabIndex={item.day === home ? 0 : -1} aria-label={said(item)} aria-pressed={chosen === item.day} onClick={() => { setStop(item.day); onChoose(item.day); }}>{Number(item.day.slice(8))}</button>; })}
          </div></div>))}</div>
      {days.some(({ unknown }) => unknown) && <p className="muted small">Los días con el número claro son de antes de tu primer registro: ahí no hay datos.</p>}
    </div>
  );
}
