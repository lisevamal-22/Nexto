"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { Activity, Compared, Created, Days, EnergyFigure, Estimates, Habits, Parts, Postponed, Projects, Routines, Totals, Weekdays, Where } from "@/components/analysis/sections";
import { useInsights } from "@/components/analysis/Observations";
import { usePeriod } from "@/components/analysis/usePeriod";
import { actionsCsv, daysCsv, DEFAULT_CHOICES, shared, type Choices } from "@/domain/analytics/export";
import { METRICS, moments, summary } from "@/domain/analytics/metrics";
import { PERIODS, spanText } from "@/domain/analytics/periods";
import { isTreatment } from "@/domain/habits";
import { shortDay } from "@/domain/dates";
import type { Snapshot } from "@/domain/types";

const save = (text: string, name: string) => { const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })); Object.assign(document.createElement("a"), { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
/** The same records with plain numbers instead of names. */
function nameless(snapshot: Snapshot): Snapshot {
  const swap = <T extends { id: string }>(records: Record<string, T>, field: string, word: string) => Object.fromEntries(Object.values(records).map((record, index) => [record.id, { ...record, [field]: `${word} ${index + 1}` }]));
  return { ...snapshot, tasks: swap(snapshot.tasks, "title", "Tarea"), projects: swap(snapshot.projects, "name", "Proyecto"), habits: swap(snapshot.habits, "name", "Hábito"), routines: swap(snapshot.routines, "name", "Rutina") } as Snapshot;
}

function Report() {
  const { world: full, grain, href, go } = usePeriod(), [choices, setChoices] = useState<Choices>(DEFAULT_CHOICES), seen = useInsights(full.today);
  const { period, today } = full, kept = shared(full, choices), world = choices.anonymous ? { ...kept, snapshot: nameless(kept.snapshot) } : kept, props = { world, grain, paper: true };
  const treatments = Object.values(full.snapshot.habits).some((habit) => !habit.example && isTreatment(habit.name)), file = `nexto-${period.from}-a-${period.to}`, notable = choices.anonymous ? [] : moments(world);
  // Observations talk about names, and look at more days than the period.
  const said = choices.anonymous ? seen.filter((item) => !/«/.test(item.title + item.text + item.facts.join())) : seen;
  const habitProps = { ...props, treatments: choices.treatments };
  return (
    <div className="page analysis report-page">
      <div className="report-controls"><p><Link href={href({}, "/analisis")}>Volver a Análisis</Link></p><h1>Llevármelo</h1>
        <p>Todo se prepara en este navegador y no se envía a ningún sitio. Elige qué días y qué incluye.</p>
        <div className="period"><span className="select"><label className="sr-only" htmlFor="periodo">Periodo</label><select id="periodo" value={period.key} onChange={(event) => go({ periodo: event.target.value, por: null, desde: null, hasta: null }, "/analisis/informe")}>{PERIODS.filter(([value]) => value !== "fechas" || period.key === "fechas").map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></span><p>{spanText(period, today).replace(/^./, (letter) => letter.toUpperCase())}</p></div>
        <label className="check"><input type="checkbox" checked={!choices.anonymous} onChange={(event) => setChoices({ ...choices, anonymous: !event.target.checked })} /> Con los nombres de tareas, proyectos y hábitos</label>
        {treatments && <label className="check"><input type="checkbox" checked={choices.treatments} onChange={(event) => setChoices({ ...choices, treatments: event.target.checked })} /> Incluir medicación y tratamientos</label>}
        <div className="choices"><button type="button" className="button primary" onClick={() => window.print()}>Imprimir o guardar en PDF</button><button type="button" className="button" onClick={() => save(actionsCsv(full, choices), `${file}-avances.csv`)}>CSV de avances</button><button type="button" className="button" onClick={() => save(daysCsv(full, choices), `${file}-dias.csv`)}>CSV por días</button></div>
        <p className="muted small">Para el PDF, elige «Guardar como PDF» como impresora. Los CSV se abren con Excel, Numbers o Google Sheets: uno tiene una fila por cada cosa hecha y el otro una por día.</p></div>
      <article className="report" aria-label="Informe">
        <header><p>Nexto. Informe personal</p><h1>{spanText(period, today).replace(/^./, (letter) => letter.toUpperCase())}</h1><p className="headline">{summary(world)}</p></header>
        <Activity {...props} /><Totals {...props} /><Compared world={world} />
        <h2 className="chapter">Tareas y proyectos</h2><Created {...props} /><Where {...props} /><Projects {...props} /><Estimates {...props} /><Postponed {...props} />
        <h2 className="chapter">Hábitos y rutinas</h2><Habits {...habitProps} /><Routines {...habitProps} />
        <h2 className="chapter">Tiempo y energía</h2><Days {...props} /><Parts {...props} /><Weekdays {...props} /><EnergyFigure {...props} />
        {said.length > 0 && <><h2 className="chapter">Observaciones</h2><p className="figure-answer">Como contexto: miran más días que este informe, y se indica cuáles.</p>{said.slice(0, 6).map((item) => <section key={item.key} className="observation"><h3>{item.title}</h3><p>{item.text}</p><p className="muted small">{item.facts.join(". ")}. Mira {spanText(item.span, today)}.</p></section>)}</>}
        {notable.length > 0 && <><h2 className="chapter">Momentos</h2><ul className="records">{notable.map((item) => <li key={item.id}><span>{item.text}</span><small>{shortDay(item.day)}</small></li>)}</ul></>}
        <h2 className="chapter">Cómo se ha calculado</h2><dl className="method">{(["tasks", "steps", "habits", "projects", "days", "outcomes", "postponed", "estimates", "project", "frequency", "routines", "moments", "weekdays", "energy"] as const).map((id) => <div key={id}><dt>{METRICS[id].name}</dt><dd>{METRICS[id].counts} {METRICS[id].missing} {METRICS[id].limits}</dd></div>)}</dl>
      </article>
    </div>
  );
}
export default function Page() { return <Suspense><Report /></Suspense>; }
