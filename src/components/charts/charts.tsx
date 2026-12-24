"use client";
import { Legend, SERIES, Textures, ticksFor, useChartId, useMarks, useWidth, type SeriesKey } from "./parts";

export interface Column { label: string; /** What is read out. */ text: string; values: Partial<Record<SeriesKey, number>>; /** Before the first record. */ unknown?: boolean }
const round = (x: number, y: number, width: number, height: number) => { const r = Math.min(4, width / 2, height); return `M${x} ${y + height}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height}Z`; };

/** Columns from zero, stacked when there is more than one series. */
export function Columns({ columns, keys, label, height = 250, fixed, mark: target, hint = "Toca o recorre una columna para ver sus cifras." }: { columns: Column[]; keys: readonly SeriesKey[]; label: string; height?: number; fixed?: number; /** A value wanted in each column. */ mark?: (number | null)[]; hint?: string }) {
  const [ref, width] = useWidth(fixed), id = useChartId(), { active, mark } = useMarks(columns.length);
  const shown = SERIES.filter(({ key }) => keys.includes(key)), total = (column: Column) => shown.reduce((sum, { key }) => sum + (column.values[key] ?? 0), 0);
  const ticks = ticksFor(Math.max(1, ...columns.map(total), ...(target ?? []).map((value) => value ?? 0))), top = ticks.at(-1)!, left = 14 + `${top}`.length * 9, bottom = 26, plot = height - bottom - 10;
  const band = (width - left) / columns.length, thick = Math.max(2, Math.min(24, band * 0.7)), y = (value: number) => 10 + plot * (1 - value / top);
  const every = Math.max(1, Math.ceil((Math.max(...columns.map(({ label: text }) => text.length)) * 8 + 10) / Math.max(1, band)));
  const known = columns.findIndex(({ unknown }) => !unknown);
  return (
    <div className="chart" ref={ref}>
      <div className="chart-top">{keys.length > 1 && <Legend keys={keys} />}{!fixed && <p className="readout" aria-hidden="true">{active === null ? <span className="muted">{hint}</span> : columns[active]!.text}</p>}</div>
      {width > 0 && <svg width={fixed ? undefined : width} height={fixed ? undefined : height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={label}>
        <Textures id={id} />
        {ticks.map((tick) => <g key={tick} aria-hidden="true"><line x1={left} x2={width} y1={y(tick)} y2={y(tick)} className={tick ? "grid" : "axis"} /><text x={left - 8} y={y(tick) + 4.5} textAnchor="end">{tick.toLocaleString("es-ES")}</text></g>)}
        {known > 0 && band * known > 70 && <text x={left + 6} y={y(0) - 10} aria-hidden="true">sin datos</text>}
        {columns.map((column, index) => {
          const x = left + band * index + (band - thick) / 2, filled = shown.filter(({ key }) => (column.values[key] ?? 0) > 0);
          let from = 0;
          return (
            <g key={index} {...(fixed ? {} : { ...mark(index), role: "img", "aria-label": column.text })} className="pick" data-active={active === index || undefined}>
              <rect x={left + band * index} y={4} width={band} height={height - bottom - 4} className="hit" />
              {filled.map(({ key }, at) => { const value = column.values[key]!, high = y(from + value), low = y(from); from += value; const gap = at ? 2 : 0, size = Math.max(1, low - high - gap), end = at === filled.length - 1; return end ? <path key={key} d={round(x, high, thick, size)} className={`fill-${key}`} style={fixed && key !== "step" ? { fill: `url(#${id}-${key})` } : undefined} /> : <rect key={key} x={x} y={high} width={thick} height={size} className={`fill-${key}`} style={fixed && key !== "step" ? { fill: `url(#${id}-${key})` } : undefined} />; })}
              {target?.[index] ? <line x1={x - 4} x2={x + thick + 4} y1={y(target[index])} y2={y(target[index])} className="wanted" /> : null}
              {index % every === 0 && (index + every <= columns.length || index === 0 || band * (columns.length - index) > column.label.length * 6.5) && <text x={left + band * (index + 0.5)} y={height - 6} textAnchor={index === 0 && band < 30 ? "start" : "middle"} aria-hidden="true">{column.label}</text>}
            </g>);
        })}
      </svg>}
    </div>
  );
}

export interface Bar { name: string; values: Partial<Record<SeriesKey, number>>; /** What it says at the end. */ text: string; detail?: string; /** Out of how many, drawn as the whole width. */ of?: number }
/** Lying bars with the value written at the end, so nothing depends on pointing at them. */
export function Bars({ bars, keys, scale }: { bars: Bar[]; keys: readonly SeriesKey[]; /** Same scale for several groups. */ scale?: number }) {
  const total = (bar: Bar) => keys.reduce((sum, key) => sum + (bar.values[key] ?? 0), 0), most = scale ?? Math.max(1e-9, ...bars.map(total));
  return (
    <div className="chart">{keys.length > 1 && <Legend keys={keys} />}
      <ul className="bars">{bars.map((bar) => (
        <li key={bar.name}><span className="bar-name">{bar.name}{bar.detail && <small>{bar.detail}</small>}</span>
          <span className="bar-track" aria-hidden="true" data-whole={bar.of ? true : undefined}>{keys.map((key) => (bar.values[key] ? <span key={key} data-series={key} style={{ width: `${((bar.values[key] ?? 0) / (bar.of ?? most)) * 100}%` }} /> : null))}</span>
          <span className="bar-value">{bar.text}</span></li>))}</ul></div>
  );
}

/** One whole in parts. From the most done to what was put aside, each with its name and number. */
export function Whole({ parts, label }: { parts: { key: string; name: string; value: number }[]; label: string }) {
  const total = parts.reduce((sum, { value }) => sum + value, 0);
  return (
    <div className="chart"><div className="whole" role="img" aria-label={`${label}: ${parts.map(({ name, value }) => `${name.toLowerCase()}, ${value}`).join("; ")}`}>{parts.map(({ key, value }) => value > 0 && <span key={key} data-part={key} style={{ width: `${(value / total) * 100}%` }} />)}</div>
      <ul className="legend whole-legend" aria-hidden="true">{parts.map(({ key, name, value }) => <li key={key}><span className="swatch" data-part={key} />{name} <strong>{value}</strong></li>)}</ul></div>
  );
}

export interface Lane { name: string; detail: string; middle: number; dots: { id: string; ratio: number; text: string }[] }
const MARKS: [number, string][] = [[0.5, "la mitad"], [1, "lo previsto"], [2, "el doble"]];
/** Every task as a dot around what was planned: half is as far as double. */
export function Ratios({ lanes, fixed }: { lanes: Lane[]; fixed?: number }) {
  const [ref, width] = useWidth(fixed), { active, mark } = useMarks(lanes.reduce((sum, lane) => sum + lane.dots.length, 0));
  const x = (ratio: number) => 12 + (width - 24) * ((Math.log2(Math.min(4, Math.max(0.25, ratio))) + 2) / 4), all = lanes.flatMap((lane) => lane.dots);
  let index = 0;
  return (
    <div className="chart" ref={ref}>{!fixed && <p className="readout" aria-hidden="true">{active === null ? <span className="muted">Cada punto es una tarea. La raya marca el valor central.</span> : all[active]!.text}</p>}
      {width > 0 && <>{lanes.map((lane) => (
        <div key={lane.name} className="lane"><p><strong>{lane.name}</strong> <span>{lane.detail}</span></p>
          <svg width={fixed ? undefined : width} height={fixed ? undefined : 52} viewBox={`0 0 ${width} 52`} role="group" aria-label={`${lane.name}: ${lane.detail}`}>
            {MARKS.map(([ratio]) => <line key={ratio} x1={x(ratio)} x2={x(ratio)} y1="2" y2="50" className={ratio === 1 ? "axis" : "grid"} />)}
            {lane.dots.map((dot, turn) => { const at = index++; return <circle key={dot.id} {...(fixed ? {} : { ...mark(at), role: "img", "aria-label": dot.text })} cx={x(dot.ratio)} cy={26 + [0, -9, 9, -16, 16][turn % 5]!} r={active === at ? 7 : 5} className="dot" />; })}
            <line x1={x(lane.middle)} x2={x(lane.middle)} y1="4" y2="48" className="middle" />
          </svg></div>))}
        <svg width={fixed ? undefined : width} height={fixed ? undefined : 20} viewBox={`0 0 ${width} 20`} aria-hidden="true">{MARKS.map(([ratio, name]) => <text key={ratio} x={x(ratio)} y="14" textAnchor="middle">{name}</text>)}</svg></>}
    </div>
  );
}

/** How far a project has got, always from 0 to 100. */
export function Progress({ points, label }: { points: { day: string; percent: number }[]; label: string }) {
  const x = (index: number) => 6 + (228 * index) / Math.max(1, points.length - 1), y = (percent: number) => 58 - percent * 0.5, last = points.at(-1)!;
  const line = points.map(({ percent }, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(percent).toFixed(1)}`).join("");
  return <svg className="progress-line" viewBox="0 0 240 64" role="img" aria-label={label}><line x1="6" x2="234" y1="58" y2="58" className="axis" /><path d={`${line}V58H6Z`} className="wash" /><path d={line} className="line" /><circle cx={x(points.length - 1)} cy={y(last.percent)} r="5" className="dot" /></svg>;
}
