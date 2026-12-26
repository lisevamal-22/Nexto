"use client";
import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { EnergyPicker, NextMove } from "@/components/NextMove";
import { Companion } from "@/components/companion/Companion";
import { DateField } from "@/components/fields";
import { addDays, dayOf, relativeDay, shortDay } from "@/domain/dates";
import { datePassed, worthReviewing } from "@/domain/next-move";
import { isTreatment, pausedOn } from "@/domain/habits";
import { count } from "@/data/usage";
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
  const [stage, setStage] = useState<"energy" | "review" | "habits" | "summary" | "next">(dated ? "review" : "energy");
  const [day, setDay] = useState<string | null>(null);
  const today = dayOf(new Date());
  // The list is fixed at the start, so nothing moves while deciding.
  const [tasks] = useState<Task[]>(() => (dated ? datePassed(snapshot.tasks, new Date(), snapshot.projects).slice(0, 7) : worthReviewing(snapshot.tasks, new Date(), snapshot.projects)));
  // Habits stay out of the way. They can only take a rest here, and only if asked.
  const [habits] = useState(() => (dated ? [] : Object.values(snapshot.habits).filter((habit) => habit.status === "active" && !habit.example && !pausedOn(habit, today) && !isTreatment(habit.name)).slice(0, 12)));
  const [resting, setResting] = useState<string[]>([]);
  const afterReview = habits.length ? "habits" : "summary";
  const [at, setAt] = useState(0);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [comingBack, setComingBack] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => setComingBack(location.search.includes("volver")), []);
  useEffect(() => { if (!dated) count("rescue"); }, [dated]);
  useEffect(() => { heading.current?.focus(); scrollTo(0, 0); }, [stage, at]);
  const decided = tasks.filter((task) => decisions[task.id]);
  const changes = decided.filter((task) => decisions[task.id] !== "keep");
  const changing = changes.length + resting.length > 0;
  const leave = () => ((stage === "review" || stage === "habits") && changing ? setStage("summary") : router.push("/"));
  const current = tasks[at];
  const decide = (decision: Decision) => {
    setDay(null);
    setDecisions({ ...decisions, [current!.id]: decision });
    if (at + 1 < tasks.length) setAt(at + 1); else setStage(afterReview);
  };
  return (
    <div className="focus rescue">
      {stage !== "next" && <button type="button" className="button quiet focus-close" onClick={leave}><X size={20} aria-hidden /> Salir</button>}
      <div className="focus-body" key={`${stage}-${at}`}>
        {stage === "energy" && <><Companion place="petReturn" moment="rescue" className="rescue-pet" />
          <h1 ref={heading} tabIndex={-1}>{comingBack ? "Vamos a ver qué sigue teniendo sentido." : "Vamos a quitarle peso."}</h1>
          <p className="lead">{tasks.length ? "Todo lo demás queda fuera de la vista. Miramos solo lo que puede importar, de una en una." : "No hay nada que repasar. Podemos ir directamente a algo pequeño."}</p>
          <EnergyPicker />
          <div className="focus-actions"><button type="button" className="button primary large" onClick={() => setStage(tasks.length ? "review" : habits.length ? "habits" : "next")}>{tasks.length ? "Empezar el repaso" : "Seguir"}</button>{tasks.length + habits.length > 0 && <button type="button" className="button large" onClick={() => setStage("next")}>Dame solo un paso</button>}</div>
        </>}
        {stage === "review" && current && <>
          <p className="focus-task">{dated && current.deadline ? `Era para el ${shortDay(current.deadline)}. ¿Qué hacemos?` : "¿Sigue teniendo sentido?"}</p>
          <h1 ref={heading} tabIndex={-1}>{current.title}</h1>
          <div className="rescue-choices">{(dated ? DATED : CHOICES).map(([value, label]) => <button key={value} type="button" className="button large" aria-pressed={decisions[current.id] === value} onClick={() => decide(value)}>{label}</button>)}</div>
          {dated && <div className="rescue-date"><label>Otra fecha <DateField min={addDays(today, 0)} value={day} onChange={setDay} /></label><button type="button" className="button" disabled={!day || day < today} onClick={() => decide(`date:${day!}`)}>Cambiar fecha</button></div>}
          <div className="focus-actions">{at > 0 && <button type="button" className="button quiet" onClick={() => setAt(at - 1)}><ArrowLeft size={18} aria-hidden /> Anterior</button>}{decided.length > 0 && <button type="button" className="button quiet" onClick={() => setStage(afterReview)}>Ya es suficiente</button>}</div>
        </>}
        {stage === "review" && !current && <><h1 ref={heading} tabIndex={-1}>No hay fechas que repasar.</h1><div className="focus-actions"><Link className="button primary large" href="/tareas">Volver a Tareas</Link></div></>}
        {stage === "habits" && <>
          <h1 ref={heading} tabIndex={-1}>¿Dejamos descansar algún hábito?</h1>
          <p className="lead">Una semana, y luego vuelven solos. Lo que ya has hecho se conserva. También puedes no tocar ninguno.</p>
          <fieldset className="rescue-habits"><legend className="sr-only">Hábitos que descansan una semana</legend>{habits.map((habit) => <label key={habit.id} className="check"><input type="checkbox" checked={resting.includes(habit.id)} onChange={(event) => setResting(event.target.checked ? [...resting, habit.id] : resting.filter((id) => id !== habit.id))} /> {habit.name}</label>)}</fieldset>
          <div className="focus-actions"><button type="button" className="button primary large" onClick={() => setStage(decided.length || resting.length ? "summary" : "next")}>{resting.length ? "Seguir" : "Seguir sin tocar ninguno"}</button></div>
        </>}
        {stage === "summary" && <>
          <h1 ref={heading} tabIndex={-1}>{changing ? "Así quedaría." : "Todo se queda como está."}</h1>
          <ul className="rescue-list">{decided.map((task) => <li key={task.id}><strong>{task.title}</strong><span>{resultOf(decisions[task.id]!)}</span></li>)}{habits.filter((habit) => resting.includes(habit.id)).map((habit) => <li key={habit.id}><strong>{habit.name}</strong><span>Descansa una semana</span></li>)}</ul>
          <div className="focus-actions">
            <button type="button" className="button primary large" onClick={() => { applyRescue(decisions, resting); if (dated) router.push("/tareas"); else setStage("next"); }}>{changing ? "Aplicar estos cambios" : "Seguir"}</button>
            <button type="button" className="button large" onClick={() => { setAt(0); setStage(tasks.length ? "review" : "habits"); }}>Cambiar algo</button>
            {changing && <Link className="button quiet" href="/">Salir sin cambiar nada</Link>}
          </div>
        </>}
        {stage === "next" && <>
          <h1 ref={heading} tabIndex={-1} className="rescue-next">Ahora solo esto.</h1>
          <NextMove tasksOnly />
          <div className="focus-actions"><Link className="button quiet" href="/">Volver a Inicio</Link></div>
        </>}
      </div>
    </div>
  );
}
