"use client";
import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { EnergyPicker, NextMove } from "@/components/NextMove";
import { DateField } from "@/components/fields";
import { addDays, dayOf, relativeDay, shortDay } from "@/domain/dates";
import { datePassed, worthReviewing } from "@/domain/next-move";
import type { Task } from "@/domain/types";
import { useApp, type Decision } from "@/state/app-store";

const CHOICES: [Decision, string][] = [["keep", "Sigue importando"], ["later", "Más adelante"], ["smaller", "Hacerlo más pequeño"], ["drop", "Ya no hace falta"]];
const DATED: [Decision, string][] = [["keep", "Dejarla como está"], ["later", "Más adelante"], ["drop", "Ya no hace falta"]];
const resultOf = (decision: Decision) => (decision.startsWith("date:") ? `Nueva fecha: ${relativeDay(decision.slice(5), dayOf(new Date()))}` : RESULT[decision as keyof typeof RESULT]);
const RESULT = { keep: "Se queda como está", later: "Vuelve la semana que viene", smaller: "Con un primer paso más corto", drop: "Se archiva. Podrás recuperarla en Tareas" };

export default function Page() { return <Suspense><Rescue /></Suspense>; }

function Rescue() {
  const { snapshot, applyRescue } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const [dated] = useState(params.has("fechas"));
  const [stage, setStage] = useState<"energy" | "review" | "summary" | "next">(dated ? "review" : "energy");
  const [day, setDay] = useState<string | null>(null);
  const today = dayOf(new Date());
  // The list is fixed at the start, so nothing moves while deciding.
  const [tasks] = useState<Task[]>(() => (dated ? datePassed(snapshot.tasks, new Date(), snapshot.projects).slice(0, 7) : worthReviewing(snapshot.tasks, new Date(), snapshot.projects)));
  const [at, setAt] = useState(0);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [comingBack, setComingBack] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => setComingBack(location.search.includes("volver")), []);
  useEffect(() => { heading.current?.focus(); scrollTo(0, 0); }, [stage, at]);
  const decided = tasks.filter((task) => decisions[task.id]);
  const changes = decided.filter((task) => decisions[task.id] !== "keep");
  const leave = () => (stage === "review" && changes.length ? setStage("summary") : router.push("/"));
  const current = tasks[at];
  const decide = (decision: Decision) => {
    setDay(null);
    setDecisions({ ...decisions, [current!.id]: decision });
    if (at + 1 < tasks.length) setAt(at + 1); else setStage("summary");
  };
  return (
    <div className="focus rescue">
      {stage !== "next" && <button type="button" className="button quiet focus-close" onClick={leave}><X size={20} aria-hidden /> Salir</button>}
      <div className="focus-body" key={`${stage}-${at}`}>
        {stage === "energy" && <>
          <h1 ref={heading} tabIndex={-1}>{comingBack ? "Vamos a ver qué sigue teniendo sentido." : "Vamos a quitarle peso."}</h1>
          <p className="lead">{tasks.length ? "Todo lo demás queda fuera de la vista. Miramos solo lo que puede importar, de una en una." : "No hay nada que repasar. Podemos ir directamente a algo pequeño."}</p>
          <EnergyPicker />
          <div className="focus-actions"><button type="button" className="button primary large" onClick={() => setStage(tasks.length ? "review" : "next")}>{tasks.length ? "Empezar el repaso" : "Seguir"}</button>{tasks.length > 0 && <button type="button" className="button large" onClick={() => setStage("next")}>Dame solo un paso</button>}</div>
        </>}
        {stage === "review" && current && <>
          <p className="focus-task">{dated && current.deadline ? `Era para el ${shortDay(current.deadline)}. ¿Qué hacemos?` : "¿Sigue teniendo sentido?"}</p>
          <h1 ref={heading} tabIndex={-1}>{current.title}</h1>
          <div className="rescue-choices">{(dated ? DATED : CHOICES).map(([value, label]) => <button key={value} type="button" className="button large" aria-pressed={decisions[current.id] === value} onClick={() => decide(value)}>{label}</button>)}</div>
          {dated && <div className="rescue-date"><label>Otra fecha <DateField min={addDays(today, 0)} value={day} onChange={setDay} /></label><button type="button" className="button" disabled={!day || day < today} onClick={() => decide(`date:${day!}`)}>Cambiar fecha</button></div>}
          <div className="focus-actions">{at > 0 && <button type="button" className="button quiet" onClick={() => setAt(at - 1)}><ArrowLeft size={18} aria-hidden /> Anterior</button>}{decided.length > 0 && <button type="button" className="button quiet" onClick={() => setStage("summary")}>Ya es suficiente</button>}</div>
        </>}
        {stage === "review" && !current && <><h1 ref={heading} tabIndex={-1}>No hay fechas que repasar.</h1><div className="focus-actions"><Link className="button primary large" href="/tareas">Volver a Tareas</Link></div></>}
        {stage === "summary" && <>
          <h1 ref={heading} tabIndex={-1}>{changes.length ? "Así quedaría." : "Todo se queda como está."}</h1>
          <ul className="rescue-list">{decided.map((task) => <li key={task.id}><strong>{task.title}</strong><span>{resultOf(decisions[task.id]!)}</span></li>)}</ul>
          <div className="focus-actions">
            <button type="button" className="button primary large" onClick={() => { applyRescue(decisions); if (dated) router.push("/tareas"); else setStage("next"); }}>{changes.length ? "Aplicar estos cambios" : "Seguir"}</button>
            <button type="button" className="button large" onClick={() => { setAt(0); setStage("review"); }}>Cambiar algo</button>
            {changes.length > 0 && <Link className="button quiet" href="/">Salir sin cambiar nada</Link>}
          </div>
        </>}
        {stage === "next" && <>
          <h1 ref={heading} tabIndex={-1} className="rescue-next">Ahora solo esto.</h1>
          <NextMove />
          <div className="focus-actions"><Link className="button quiet" href="/">Volver a Inicio</Link></div>
        </>}
      </div>
    </div>
  );
}
