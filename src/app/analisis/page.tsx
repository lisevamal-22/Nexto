"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { Observation, Observations, useInsights } from "@/components/analysis/Observations";
import { Activity, Choice, Compared, Created, Days, EnergyFigure, Estimates, Habits, Lead, Parts, Postponed, Projects, Returns, Routines, Totals, Weekdays, Where, type View } from "@/components/analysis/sections";
import { usePeriod } from "@/components/analysis/usePeriod";
import { Companion } from "@/components/companion/Companion";
import { DateField } from "@/components/fields";
import { moments, summary } from "@/domain/analytics/metrics";
import { GRAINS, PERIODS, spanText } from "@/domain/analytics/periods";
import { shortDay } from "@/domain/dates";

const VIEWS = [["resumen", "Resumen"], ["tareas", "Tareas y proyectos"], ["habitos", "Hábitos y rutinas"], ["tiempo", "Tiempo y energía"], ["observaciones", "Observaciones"]] as const;

function Analysis() {
  const asked = useSearchParams().get("vista"), [key] = VIEWS.find(([name]) => name === asked) ?? VIEWS[0];
  const current = useRef<HTMLElement>(null);
  // On a phone the views are a strip, and the open one may be out of sight.
  useEffect(() => { const strip = current.current, link = strip?.querySelector<HTMLElement>("[aria-current]"); if (strip && link) strip.scrollLeft = link.offsetLeft - strip.offsetLeft - 16; }, [key]);
  const { world, grain, grains, href, go } = usePeriod(), { period, today } = world, props = { world, grain };
  const own = (records: Record<string, { example: boolean }>) => Object.values(records).some(({ example }) => !example), { snapshot } = world;
  const blank = !world.facts.list.length && (key === "habitos" ? !own(snapshot.habits) : key === "tareas" ? !own(snapshot.tasks) && !own(snapshot.projects) : key !== "observaciones");
  return (
    <div className="page analysis">
      <h1>Análisis</h1>
      <nav ref={current} className="views" aria-label="Vistas de análisis">{VIEWS.map(([name, label]) => <Link key={name} href={href({ vista: name === "resumen" ? null : name })} scroll={false} aria-current={name === key ? "page" : undefined}>{label}</Link>)}</nav>
      {key !== "observaciones" && <div className="period">
        <span className="select"><label className="sr-only" htmlFor="periodo">Periodo</label><select id="periodo" value={period.key} onChange={(event) => go({ periodo: event.target.value, por: null, ...(event.target.value === "fechas" ? { desde: period.from, hasta: period.to } : { desde: null, hasta: null }) })}>{PERIODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></span>
        {period.key === "fechas" ? <div className="period-dates"><label htmlFor="desde">Desde</label><DateField id="desde" value={period.from} onChange={(day) => day && go({ desde: day })} /><label htmlFor="hasta">Hasta</label><DateField id="hasta" value={period.to} onChange={(day) => day && go({ hasta: day })} /></div> : null}
        <p aria-live="polite">{spanText(period, today).replace(/^./, (letter) => letter.toUpperCase())}{period.open && ", hasta hoy"}</p>
        <Link className="text-button" href={href({ vista: null }, "/analisis/informe")}>Llevármelo</Link>
      </div>}
      {blank ? <Nothing /> : key === "resumen" ? <Summary {...props} wider={href({ periodo: "3-meses", por: null, desde: null, hasta: null })} tools={grains.length > 1 && <Choice name="tramos" label="Agrupar" options={GRAINS.filter(([name]) => grains.includes(name))} value={grain} onChange={(por) => go({ por })} />} />
        : key === "tareas" ? <><Activity {...props} keys={["step", "task"]} title="¿Cómo han avanzado tus tareas?" /><Created world={world} /><Where world={world} /><Projects {...props} /><details className="fold page-fold wide-fold"><summary>Más detalle</summary><Estimates world={world} /><Postponed world={world} /><Lead world={world} /></details></>
        : key === "habitos" ? <><Habits world={world} /><Routines world={world} /><Returns world={world} /></>
        : key === "tiempo" ? <><Days world={world} /><Parts world={world} /><Weekdays world={world} /><EnergyFigure world={world} /></>
        : <Observations today={today} />}
    </div>
  );
}

/** Nothing recorded yet: one calm place, with its companion. */
function Nothing() {
  return <div className="analysis-empty"><Companion place="petHome" moment="empty" /><div><p className="headline">Aquí irás viendo cómo avanzas, a tu manera.</p><p>Empieza con lo que ya haces: marca un paso, una tarea o un hábito y aparecerá aquí. Los ejemplos no cuentan, y no hay nada que cumplir.</p><p className="choices"><Link className="button primary" href="/">Ir a Inicio</Link></p></div></div>;
}
function Summary({ world, grain, tools, wider }: View & { tools: React.ReactNode; wider: string }) {
  const seen = useInsights(world.today, true).slice(0, 2), notable = moments(world), quiet = !world.list.length;
  return (
    <>
      <p className="headline">{summary(world)}</p>
      {/* A row of zeros says nothing the sentence has not said. */}
      {quiet ? world.period.key !== "3-meses" && <p className="choices"><Link className="button" href={wider}>Ver los últimos 3 meses</Link></p> : <><div className="grain-tools">{tools}</div><Activity world={world} grain={grain} /><Totals world={world} /></>}
      {seen.length > 0 && <section className="figure seen"><h2>Lo que se repite</h2>{seen.map((item) => <Observation key={item.key} item={item} today={world.today} />)}</section>}
      {!quiet && <Compared world={world} />}
      {notable.length > 0 && <section className="figure"><h2>Momentos</h2><ul className="records">{notable.slice(0, 8).map((item) => <li key={item.id}>{item.href ? <Link href={item.href}>{item.text}</Link> : item.text}<small>{shortDay(item.day)}</small></li>)}</ul></section>}
    </>
  );
}
export default function Page() { return <Suspense><Analysis /></Suspense>; }
