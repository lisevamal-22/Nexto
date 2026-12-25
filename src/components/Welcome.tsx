"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { rankHabits } from "@/domain/habit-moves";
import { rankTasks } from "@/domain/next-move";
import { currentStep } from "@/domain/steps";
import { useApp } from "@/state/app-store";
import { Companion } from "./companion/Companion";

/** Shown once after a break. No counts, no days, one easy thing. */
export function Welcome() {
  const { snapshot, endReturn, begin } = useApp();
  const router = useRouter();
  const easy = rankTasks({ tasks: snapshot.tasks, events: [], energy: "low", now: new Date(), situation: { obstacle: "motivation" } })[0]?.task;
  const step = easy && currentStep(easy);
  const habit = rankHabits({ snapshot, events: [], energy: "low", now: new Date() }).find((move) => !move.routine);
  return (
    <div className="page welcome">
      <Companion place="petReturn" moment="returned" sizes="190px" />
      <h1>¡Qué bien que estés por aquí!</h1>
      <p>No hace falta recuperar todo lo pendiente. Vamos a ver qué sigue teniendo sentido.</p>
      {easy && step ? <div className="welcome-step"><p>Si te apetece algo fácil:</p><strong>{step.title}</strong><small>{step.microId ? `Para ${easy.title}, ` : ""}{step.minutes} min</small>
        <button type="button" className="button primary large" onClick={() => { endReturn(); begin(easy.id); router.push(`/empezar/${easy.id}`); }}>Empezar con esto</button></div>
        : <Link className="button primary large" href="/desbloquear" onClick={endReturn}>Contarme qué tal</Link>}
      {habit && <p className="welcome-habit">{easy ? "O algo tuyo:" : "O si te apetece:"} <button type="button" className="button" onClick={() => { endReturn(); router.push(`/empezar/habito/${habit.habit.id}?minimo`); }}>{habit.title}</button></p>}
      <div className="choices">{easy && <Link className="button" href="/rescate?volver" onClick={endReturn}>Repasar lo pendiente</Link>}<button type="button" className="button quiet" onClick={endReturn}>Ir a Inicio</button></div>
    </div>
  );
}
