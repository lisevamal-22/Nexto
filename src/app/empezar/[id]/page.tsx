"use client";
import { Pause, Play, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Companion } from "@/components/companion/Companion";
import { useTimer } from "@/components/useTimer";
import { allStepsDone, isOpen } from "@/domain/progress";
import { currentStep } from "@/domain/steps";
import type { EffortLevel } from "@/domain/types";
import { useApp } from "@/state/app-store";

export default function Focus() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const app = useApp();
  const task = app.snapshot.tasks[id];
  const timer = useTimer();
  const [celebrating, setCelebrating] = useState<"step" | "enough" | "done" | null>(null);
  const [level, setLevel] = useState<EffortLevel | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = task && currentStep(task);
  useEffect(() => { heading.current?.focus(); }, [celebrating, step?.title]);
  // Undoing it, or not being able to save it, brings back the task as it was: then there is nothing to celebrate.
  const [before, setBefore] = useState<string | null>(null);
  const celebrate = (what: "step" | "enough" | "done") => { setBefore(task?.rev ?? null); setCelebrating(what); };
  const takenBack = !!celebrating && task?.rev === before;
  useEffect(() => { if (takenBack) setCelebrating(null); }, [takenBack]);

  if (!task || !step || (!isOpen(task) && !celebrating)) {
    return <div className="focus"><div className="focus-body"><h1 ref={heading} tabIndex={-1}>Esta tarea ya no está pendiente.</h1><div className="focus-actions"><Link className="button primary large" href="/">Volver a Inicio</Link></div></div></div>;
  }
  if (celebrating) {
    const finished = task.status === "done" || task.status === "archived";
    const complete = !finished && celebrating === "step" && allStepsDone(task);
    return (
      <div className="focus focus-celebrate"><div className="focus-body">
        <Companion place="petDone" sizes="270px" moment={finished ? "task" : celebrating === "enough" ? "partial" : "step"} />
        <h1 ref={heading} tabIndex={-1}>{finished ? "Terminada." : celebrating === "enough" ? "Eso cuenta." : level ? `Versión ${{ min: "mínima", mid: "intermedia", full: "completa" }[level]} hecha.` : "¡Bien! Ya has avanzado un paso."}</h1>
        <p>{finished ? `«${task.title}» ya no ocupa sitio en tu cabeza.` : celebrating === "enough" ? "Lo que has hecho queda apuntado. Mañana será más fácil retomarlo." : complete ? "Has hecho todos los pasos. ¿La damos por terminada?" : level ? "Ya es un logro de hoy. ¿Quieres continuar o prefieres dejarlo aquí?" : "¿Quieres continuar o prefieres dejarlo aquí?"}</p>
        <div className="focus-actions">
          {celebrating === "step" && !finished && (complete ? <button type="button" className="button primary large" onClick={() => { app.finish(task.id); celebrate("done"); }}>Dar la tarea por terminada</button> : <button type="button" className="button primary large" onClick={() => setCelebrating(null)}>Continuar</button>)}
          <button type="button" className={finished || celebrating === "enough" ? "button primary large" : "button large"} onClick={() => router.push("/")}>{celebrating === "step" && !finished ? "Dejarlo aquí" : "Volver a Inicio"}</button>
          {celebrating === "step" && !finished && !complete && <button type="button" className="button quiet" onClick={() => { app.finish(task.id); celebrate("done"); }}>Dar la tarea por terminada</button>}
          {celebrating === "step" && !finished && <button type="button" className="button quiet" onClick={() => { app.discuss(task.id, "plan"); router.push("/desbloquear"); }}>Cambio de plan</button>}
        </div>
      </div></div>
    );
  }
  const left = step.minutes * 60 - timer.seconds;
  const shown = Math.abs(left);
  return (
    <div className="focus">
      <Link className="button quiet focus-close" href="/"><X size={20} aria-hidden /> Salir</Link>
      <div className="focus-body">
        {step.microId && <p className="focus-task">{task.title}</p>}
        <h1 ref={heading} tabIndex={-1}>{step.title}</h1>
        <div className="timer">
          <span className="timer-value" role="timer" aria-label="Temporizador">{timer.used && left < 0 ? "+" : ""}{Math.floor(shown / 60)}:{String(shown % 60).padStart(2, "0")}</span>
          <button type="button" className="button" onClick={timer.toggle}>{timer.running ? <><Pause size={18} aria-hidden /> Pausar</> : <><Play size={18} aria-hidden /> {timer.used ? "Continuar" : "Poner temporizador"}</>}</button>
          <p role="status">{timer.used && left <= 0 ? "Ya ha pasado el rato. Seguir y parar están igual de bien." : ""}</p>
        </div>
        <Companion place="petDone" moment="starting" className="focus-pet" />
        <div className="focus-actions">
          <button type="button" className="button primary large" onClick={() => { setLevel(task.microactions.find((micro) => micro.id === step.microId)?.level ?? null); app.completeStep(task.id, timer.take()); celebrate(step.microId ? "step" : "done"); }}>Hecho</button>
          <button type="button" className="button large" onClick={() => { app.enoughForToday(task.id, timer.take()); celebrate("enough"); }}>Con esto me vale por hoy</button>
          <button type="button" className="button quiet" disabled={app.thinking} onClick={() => void app.makeSmaller(task.id)}>{app.thinking ? "Pensando…" : "Hazlo más pequeño"}</button>
          <button type="button" className="button quiet" onClick={() => { app.discuss(task.id, "obstacle"); router.push("/desbloquear"); }}>Me he atascado</button>
        </div>
      </div>
    </div>
  );
}
