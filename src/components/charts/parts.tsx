"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { MetricId, Row } from "@/domain/analytics/metrics";
import { METRICS } from "@/domain/analytics/metrics";
import Link from "next/link";

/* Shared by every chart: colour with a second sign beside it, exact values without a mouse, and the same data as a table. */

export const SERIES = [{ key: "step", name: "Pasos" }, { key: "task", name: "Tareas" }, { key: "habit", name: "Hábitos" }] as const;
export type SeriesKey = (typeof SERIES)[number]["key"];

/** Fills for paper in black and white, one set per chart so ids never clash. */
export function Textures({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`${id}-task`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" className="fill-task" /><rect width="1.4" height="5" className="fill-sheet" /></pattern>
      <pattern id={`${id}-habit`} width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" className="fill-habit" /><circle cx="2.5" cy="2.5" r="1" className="fill-sheet" /></pattern>
    </defs>
  );
}
export function Legend({ keys }: { keys: readonly SeriesKey[] }) {
  return <ul className="legend" aria-hidden="true">{SERIES.filter(({ key }) => keys.includes(key)).map(({ key, name }) => <li key={key}><span className="swatch" data-series={key} />{name}</li>)}</ul>;
}

export interface TableData { head: string[]; rows: (string | number)[][] }
export function DataTable({ head, rows }: TableData) {
  return <div className="table-scroll"><table className="data-table"><thead><tr>{head.map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((value, at) => (at ? <td key={at}>{typeof value === "number" ? value.toLocaleString("es-ES", { maximumFractionDigits: 1 }) : value}</td> : <th key={at} scope="row">{value}</th>))}</tr>)}</tbody></table></div>;
}
export function Records({ rows, title }: { rows: Row[]; title?: string }) {
  const [limit, setLimit] = useState(12);
  if (!rows.length) return null;
  return <>{title && <p className="records-title">{title}</p>}<ul className="records">{rows.slice(0, limit).map((row, index) => <li key={`${row.id}${index}`}>{row.href ? <Link href={row.href}>{row.title}</Link> : <span>{row.title}</span>}<small>{row.detail}</small></li>)}</ul>{rows.length > limit && <button type="button" className="text-button" onClick={() => setLimit(limit + 60)}>Ver más ({rows.length - limit})</button>}</>;
}
export function Meaning({ metric }: { metric: MetricId }) {
  const { counts, source, missing, limits } = METRICS[metric];
  return <p className="meaning">{counts} {source} {missing} {limits}</p>;
}

/** A question, its answer in a sentence, the drawing, and one fold with the table, the meaning and the records. */
export function Figure({ title, answer, metric, table, rows, children, still, tools }: { title: string; answer: ReactNode; metric: MetricId; table?: TableData; rows?: Row[]; children?: ReactNode; still?: boolean; tools?: ReactNode }) {
  return (
    <section className="figure"><div className="figure-head"><h2>{title}</h2>{tools}</div><p className="figure-answer">{answer}</p>{children}
      {!still && <details className="fold figure-fold"><summary>Ver los datos</summary>{table && <DataTable {...table} />}<Meaning metric={metric} />{rows && <Records rows={rows} />}</details>}
    </section>
  );
}

/** Width of the place it is in. On paper it is fixed, because nothing measures there. */
export function useWidth(fixed?: number): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null), [width, setWidth] = useState(fixed ?? 0);
  useEffect(() => {
    if (fixed || !ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry!.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [fixed]);
  return [ref, width];
}

/** One stop with the keyboard for the whole chart; the arrows move inside it. */
export function useMarks(count: number, rows = 1) {
  const [active, setActive] = useState<number | null>(null), [stop, setStop] = useState(0);
  const refs = useRef<(Element | null)[]>([]);
  const last = Math.max(0, count - 1), home = Math.min(stop, last);
  const move = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: rows, ArrowUp: -rows, Home: -count, End: count }[event.key];
    if (!by) { if (event.key === "Escape") setActive(null); return; }
    event.preventDefault();
    const next = Math.min(last, Math.max(0, home + by));
    setStop(next); (refs.current[next] as HTMLElement | SVGElement | null)?.focus();
  };
  const mark = (index: number) => ({ ref: (node: Element | null) => { refs.current[index] = node; }, tabIndex: index === home ? 0 : -1, onFocus: () => { setActive(index); setStop(index); }, onBlur: () => setActive(null), onPointerEnter: () => setActive(index), onPointerLeave: (event: { pointerType?: string }) => { if (event.pointerType === "mouse") setActive(null); }, onClick: () => { setActive(index); setStop(index); }, onKeyDown: move });
  return { active: active !== null && active <= last ? active : null, mark };
}
export const useChartId = () => `c${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

/** Clean steps that end above the highest value. */
export function ticksFor(most: number): number[] {
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000].find((size) => most / size <= 4) ?? 5000;
  return Array.from({ length: Math.max(1, Math.ceil(most / step)) + 1 }, (_, index) => index * step);
}
