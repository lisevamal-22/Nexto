"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useMemo, useState } from "react";
import { savedInsights, insightsOf, type Insight } from "@/domain/analytics/insights";
import { spanText } from "@/domain/analytics/periods";
import { viewHref } from "@/domain/analytics/answers";
import { isSensitive } from "@/domain/safety";
import { shortDay } from "@/domain/dates";
import { localDay } from "@/domain/dayparts";
import { preferencesOf, useApp } from "@/state/app-store";

/** `after`: once the figures are on the screen, because looking for what repeats goes through every record. */
export function useInsights(today: string, after = false): Insight[] {
  const snapshot = useApp((state) => state.snapshot), [ready, setReady] = useState(!after);
  useEffect(() => { const frame = requestAnimationFrame(() => startTransition(() => setReady(true))); return () => cancelAnimationFrame(frame); }, []);
  return useMemo(() => (!ready || isSensitive(snapshot, new Date()) ? [] : insightsOf(snapshot, today)), [ready, snapshot, today]);
}
export function Observation({ item, today }: { item: Insight; today: string }) {
  const { keepInsight, dismissInsight, send } = useApp(), router = useRouter(), thinking = useApp((state) => state.thinking);
  return (
    <article className="observation"><p className="observation-kind">{item.group}. {item.firm ? "Se repite" : "Primeros indicios"}</p><h3>{item.title}</h3><p>{item.text}</p>
      <ul className="observation-facts">{item.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
      <details className="fold"><summary>Por qué lo ves</summary><p>{item.why} Mira {spanText(item.span, today)}. Es una observación, no una explicación.</p></details>
      <div className="observation-actions">
        {item.idea && <Link className="button" href={item.idea.href}>{item.idea.text}</Link>}<button type="button" className="button" onClick={() => keepInsight(item)}>Guardar</button>
        <button type="button" className="text-button" onClick={() => dismissInsight(item)}>No me interesa</button>
        {item.view !== "resumen" && <Link className="text-button" href={viewHref(item.view, "3-meses")}>Ver los datos</Link>}
        <button type="button" className="text-button" disabled={thinking} onClick={() => { void send("¿Qué puedo aprender de mis estadísticas?"); router.push("/desbloquear"); }}>Preguntar al asistente</button>
      </div></article>
  );
}
export function Observations({ today }: { today: string }) {
  const snapshot = useApp((state) => state.snapshot), { dropInsight } = useApp(), list = useInsights(today), saved = savedInsights(snapshot, "saved"), dismissed = savedInsights(snapshot, "dismissed"),
    gone = [...dismissed.map(({ id, title }) => ({ id, title })), ...(snapshot.memories.daypart?.status === "dismissed" && !dismissed.some(({ key }) => key === "daypart") ? [{ id: "daypart", title: "El momento del día en que más avanzas" }] : [])], on = preferencesOf(snapshot).detectPatterns;
  return (
    <>
      <p className="lead">{!on ? "Has pedido que no me fije en patrones, así que aquí no hay nada nuevo." : list.length ? "Cosas que se repiten en tus registros. Pueden no ser importantes: eso lo sabes tú." : "Todavía no veo nada que se repita con claridad. Hacen falta al menos dos semanas y diez avances, y a veces simplemente no hay un patrón."}</p>
      {!on && <p><Link href="/configuracion/asistente#memoria">Cambiarlo en Configuración</Link></p>}
      {list.length > 0 && <h2 className="sr-only">Lo que se repite ahora</h2>}
      {list.slice(0, 6).map((item) => <Observation key={item.key} item={item} today={today} />)}
      {saved.length > 0 && <section className="figure"><h2>Guardadas</h2><p className="figure-answer">Como eran el día que las guardaste.</p>{saved.map((item) => <article key={item.id} className="observation kept"><h3>{item.title}</h3><p>{item.text}</p><ul className="observation-facts">{item.facts.map((fact) => <li key={fact}>{fact}</li>)}</ul><p className="muted small">Guardada el {shortDay(localDay(item.createdAt))}. Mira {spanText(item, today)}. <button type="button" className="text-button" onClick={() => dropInsight(item.id)}>Quitar</button></p></article>)}</section>}
      {gone.length > 0 && <details className="fold page-fold"><summary>Las que no te interesan</summary><ul className="records">{gone.map((item) => <li key={item.id}><span>{item.title}</span><button type="button" className="text-button" onClick={() => dropInsight(item.id)}>Volver a tenerla en cuenta</button></li>)}</ul></details>}
      <p className="muted small observations-foot">Lo que uso para proponerte cosas está en <Link href="/configuracion/asistente#memoria">Lo que recuerdo de ti</Link>.</p>
    </>
  );
}
