"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { deadlineText } from "@/components/TaskRow";
import { EnergyPicker } from "@/components/NextMove";
import { useNow } from "@/components/useNow";
import { answer } from "@/domain/analytics/answers";
import { insightsOf } from "@/domain/analytics/insights";
import { periodOf } from "@/domain/analytics/periods";
import { dayOf, isDay, longDay, addDays } from "@/domain/dates";
import { advancesOn, focusCandidates, focusWeek, openToday, reviewedPeriod, toDecide } from "@/domain/review";
import { capitalize } from "@/domain/text";
import type { Task } from "@/domain/types";
import { preferencesOf, useApp } from "@/state/app-store";

function Review() {
  const kind = useSearchParams().get("de") === "semana" ? "semana" : "dia";
  return (
    <div className="page review-page">
      <nav className="views" aria-label="Repasos">{([["dia", "Del día"], ["semana", "De la semana"]] as const).map(([key, label]) => <Link key={key} href={`/repaso?de=${key}`} aria-current={key === kind ? "page" : undefined}>{label}</Link>)}</nav>
      {kind === "dia" ? <Daily key="dia" /> : <Weekly key="semana" />}
      <p className="review-end"><Link className="button primary" href="/">Listo</Link> <span className="muted">Puedes dejarlo a medias. Lo que has decidido se queda y lo demás sigue como estaba.</span></p>
    </div>
  );
}
export default function Page() { return <Suspense><Review /></Suspense>; }

function Daily() {
  const snapshot = useApp((state) => state.snapshot), now = useNow(), today = dayOf(now);
  const advances = advancesOn(snapshot, today);
  return <>
    <h1>¿Cómo ha ido el día?</h1><p className="muted">{capitalize(longDay(today))}</p>
    <section><h2>Lo que ha avanzado</h2>{advances.length ? <ul className="review-list">{advances.map((item) => <li key={item.id}><span className="mark" aria-hidden="true" /><span>{item.title}<small>{item.note}</small></span></li>)}</ul> : <p>Hoy no hay nada apuntado, y también vale. Si hiciste algo, <Link href="/desbloquear">cuéntamelo</Link>.</p>}</section>
    <section><h2>Lo que sigue abierto</h2><Decide find={(world) => openToday(world, new Date())} empty="Nada de hoy necesita que decidas." /></section>
    <section><EnergyPicker /></section>
  </>;
}

function Weekly() {
  const { snapshot } = useApp(), now = useNow(), today = dayOf(now), period = reviewedPeriod(today), { from, to } = periodOf(period, today);
  const progress = answer("progress", period, snapshot, today), habits = answer("habits_kept", period, snapshot, today), [insight] = insightsOf(snapshot, today);
  const done = Object.values(snapshot.tasks).filter((task) => !task.example && task.status === "done" && task.completedAt && dayOf(new Date(task.completedAt)) >= from && dayOf(new Date(task.completedAt)) <= to).sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  return <>
    <h1>¿Cómo ha ido la semana?</h1>
    <section><h2>Lo que ha salido</h2><p>{progress.text}</p>{done.length > 0 && <ul className="review-list">{done.slice(0, 5).map((task) => <li key={task.id}><span className="mark" aria-hidden="true" /><span>{task.title}</span></li>)}</ul>}<p>{habits.text}</p><p><Link href={progress.href}>Verlo en Análisis</Link></p></section>
    {insight && <section><h2>Una cosa que he visto</h2><p><strong>{insight.title}.</strong> {insight.text}</p></section>}
    <section><h2>Lo que necesita una decisión</h2><Decide find={(world) => toDecide(world, new Date())} empty="Nada. Todo está en su sitio." /></section>
    <Focus />
  </>;
}

/** One at a time. The list is taken when the page opens, so deciding never makes it grow. */
function Decide({ find, empty }: { find: (snapshot: ReturnType<typeof useApp.getState>["snapshot"]) => Task[]; empty: string }) {
  const app = useApp(), [ids] = useState(() => find(app.snapshot).map(({ id }) => id)), [at, setAt] = useState(0), [other, setOther] = useState(false);
  const today = dayOf(new Date()), task = app.snapshot.tasks[ids[at] ?? ""];
  const next = () => { setAt(at + 1); setOther(false); };
  if (!ids.length) return <p>{empty}</p>;
  if (!task) return at >= ids.length ? <p role="status">Ya está. Lo que has dejado sigue donde estaba.</p> : <button type="button" className="button" onClick={next}>Seguir</button>;
  return (
    <div className="decide" aria-live="polite"><h3>{task.title}</h3>{task.deadline && task.deadlineConfirmed && <p className="muted">{deadlineText(task.deadline, today)}</p>}
      {other ? <div className="choices"><button type="button" className="button" onClick={() => { app.postpone(task.id, "tomorrow"); next(); }}>Mañana</button><button type="button" className="button" onClick={() => { app.postpone(task.id, "week"); next(); }}>La semana que viene</button><label className="confirm-date">Otro <input type="date" min={addDays(today, 1)} onChange={(event) => { if (isDay(event.target.value) && event.target.value > today) { app.postponeUntil(task.id, event.target.value); next(); } }} /></label></div>
        : <div className="choices"><button type="button" className="button" onClick={next}>Sigue en pie</button><button type="button" className="button" onClick={() => setOther(true)}>Otro día</button><button type="button" className="button" onClick={() => { app.archive(task.id); next(); }}>Ya no hace falta</button></div>}
    </div>
  );
}

function Focus() {
  const { snapshot, configure } = useApp(), { monday, next } = focusWeek(dayOf(new Date()));
  const { weekFocus } = preferencesOf(snapshot), chosen = weekFocus?.monday === monday ? weekFocus.taskIds.filter((id) => snapshot.tasks[id]) : [];
  const [offered] = useState(() => [...new Set([...chosen, ...focusCandidates(snapshot, new Date()).map(({ id }) => id)])]);
  const list = offered.flatMap((id) => snapshot.tasks[id] ?? []);
  return <section><h2>{next ? "Lo que importa la semana que viene" : "Lo que importa esta semana"}</h2>
    {list.length ? <><p>Elige hasta tres. Esa semana saldrán antes en «Siguiente paso», y nada más.</p><ul className="focus-list">{list.map((task) => { const on = chosen.includes(task.id); return <li key={task.id}><label className="check"><input type="checkbox" checked={on} disabled={!on && chosen.length >= 3} onChange={() => configure({ weekFocus: { monday, taskIds: on ? chosen.filter((id) => id !== task.id) : [...chosen, task.id] } })} /> <span>{task.title}</span></label></li>; })}</ul></> : <p>No hay tareas entre las que elegir.</p>}</section>;
}
