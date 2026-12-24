"use client";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { rankTasks } from "@/domain/next-move";
import { SCORING } from "@/domain/scoring-config";
import { allStepsDone, isOpen } from "@/domain/progress";
import { currentStep, effortOf } from "@/domain/steps";
import type { Energy } from "@/domain/types";
import { preferencesOf, situationOf, useApp } from "@/state/app-store";
import { useNow } from "./useNow";

const ENERGY: [Energy, string][] = [["low", "Baja"], ["medium", "Media"], ["high", "Alta"]];

export function EnergyPicker() {
  const energy = useApp((state) => preferencesOf(state.snapshot).energy);
  const setEnergy = useApp((state) => state.setEnergy);
  return (
    <fieldset className="energy"><legend>Tu energía ahora</legend>
      <div>{ENERGY.map(([value, label], index) => (
        <label key={value}><input type="radio" name="energia" value={value} checked={energy === value} onChange={() => setEnergy(value)} />
          <span><svg viewBox="0 0 16 14" aria-hidden="true">{[0, 1, 2].map((bar) => <rect key={bar} x={bar * 6} y={9 - bar * 4} width="4" height={5 + bar * 4} opacity={bar <= index ? 1 : 0.25} />)}</svg>{label}</span></label>))}</div>
    </fieldset>
  );
}

export function useRanking({ projectId = null, includeLater = false }: { projectId?: string | null; includeLater?: boolean } = {}) {
  const { snapshot, skipped, situation } = useApp();
  const now = useNow();
  return useMemo(() => rankTasks({ tasks: snapshot.tasks, projects: snapshot.projects, blocks: snapshot.blocks, includeLater, events: preferencesOf(snapshot).detectPatterns ? Object.values(snapshot.events) : [], situation: situationOf({ snapshot, situation }), energy: preferencesOf(snapshot).energy, now: new Date(Math.max(now.getTime(), Date.now())), skipped }).filter((candidate) => !projectId || candidate.task.projectId === projectId), [snapshot, skipped, situation, now, projectId, includeLater]);
}

export function NextMove({ taskId = null, projectId = null, quiet = false }: { taskId?: string | null; projectId?: string | null; /** Smaller, for pages where it is not the only thing. */ quiet?: boolean }) {
  const app = useApp();
  const router = useRouter();
  const [pinned, setPinned] = useState<string | null>(taskId);
  const [showMore, setShowMore] = useState(false);
  const ranking = useRanking({ projectId });
  const wider = useRanking({ projectId, includeLater: true });
  const best = (pinned ? wider.find((candidate) => candidate.task.id === pinned) : undefined) ?? ranking[0];
  const energy = preferencesOf(app.snapshot).energy;
  // A change of energy asks for a fresh recommendation.
  const lastEnergy = useRef(energy);
  useEffect(() => { if (lastEnergy.current !== energy) { lastEnergy.current = energy; setPinned(null); setShowMore(false); } }, [energy]);

  if (best && app.rejections >= SCORING.rejectionsBeforeAsking) {
    return (
      <section className="move move-empty" aria-labelledby="siguiente">
        <div className="move-main"><p className="move-label" id="siguiente">Siguiente paso</p><h2>¿Qué te frena más ahora?</h2>
          <p className="move-reason">Con eso busco algo que encaje mejor.</p>
          <div className="move-actions"><button type="button" className="button" onClick={() => app.answerObstacle("time")}>El tiempo</button><button type="button" className="button" onClick={() => app.answerObstacle("motivation")}>Las ganas</button><button type="button" className="button" onClick={() => app.answerObstacle("clarity")}>No saber cómo empezar</button></div></div>
      </section>
    );
  }

  if (!best && projectId) return null;
  if (!best) {
    const passed = [...app.skipped].some((id) => !!app.snapshot.tasks[id] && isOpen(app.snapshot.tasks[id]));
    return (
      <section className="move move-empty" aria-labelledby="siguiente">
        <div className="move-main"><p className="move-label" id="siguiente">Siguiente paso</p><h2>{passed ? "Eso era todo lo que tenía." : "No hay nada esperando."}</h2>
          <p className="move-reason">{passed ? "Puedes descansar, soltar lo que tengas en la cabeza o volver a mirar lo anterior." : "Puedes descansar o soltar lo que tengas en la cabeza."}</p>
          <div className="move-actions"><Link className="button primary" href="/desbloquear">Soltar algo</Link>{passed && <button type="button" className="button" onClick={app.clearSkipped}>Volver a mirarlas</button>}</div></div>
      </section>
    );
  }
  const { task } = best;
  const step = currentStep(task);
  const done = task.microactions.filter((micro) => micro.doneAt).length;
  const complete = allStepsDone(task);
  const others = wider.filter((candidate) => candidate.task.id !== task.id).slice(0, 3);
  const leave = (action: () => void) => () => { setPinned(null); setShowMore(false); action(); };
  return (
    <section className={quiet ? "move move-quiet" : "move"} aria-labelledby="siguiente">
      <div className="move-main" key={`${task.id}-${step.title}`}>
        <p className="move-label" id="siguiente">Siguiente paso</p>
        <h2>{step.title}</h2>
        {step.microId && <p className="move-task">Para <strong>{task.title}</strong>{done > 0 && <span>. Ya llevas {done === 1 ? "un paso hecho" : `${done} pasos hechos`}</span>}</p>}
      </div>
      <p className="move-time"><strong>{step.minutes}</strong><span>min</span><small>{effortOf(task)}</small></p>
      <p className="move-reason">{complete ? "Has hecho todos sus pasos. Quizá ya esté terminada." : best.reason}</p>
      <div className="move-actions">
        {complete ? <button type="button" className="button primary large" onClick={leave(() => app.finish(task.id))}>Darla por terminada</button> : <button type="button" className="button primary large" onClick={() => { app.begin(task.id); router.push(`/empezar/${task.id}`); }}>Empezar</button>}
        <button type="button" className="button" disabled={app.thinking} onClick={() => { setPinned(task.id); void app.makeSmaller(task.id); }}>{app.thinking ? "Pensando…" : "Hazlo más pequeño"}</button>
        <button type="button" className="button" onClick={leave(() => app.skip(task.id))}>Otra sugerencia</button>
        <MoreMenu items={[
          ...(others.length ? [["Ver más opciones", () => setShowMore(true)] as const] : []),
          ...(energy !== "low" ? [["Tengo poca energía", () => app.setEnergy("low")] as const] : []),
          ["Ahora no, en unas horas", leave(() => app.postpone(task.id, "later"))], ["Ahora no, mañana", leave(() => app.postpone(task.id, "tomorrow"))],
          ["Ahora no, la semana que viene", leave(() => app.postpone(task.id, "week"))], ["Abrir la tarea", () => router.push(`/tareas/${task.id}`)], ["Descartar", leave(() => app.archive(task.id))],
        ]} />
      </div>
      {showMore && others.length > 0 && <div className="move-others"><p>También podrías:</p><ul>{others.map((candidate) => { const other = currentStep(candidate.task); return (
        <li key={candidate.task.id}><button type="button" onClick={() => { setPinned(candidate.task.id); setShowMore(false); }}><span>{candidate.task.title}</span><small>{other.minutes} min para empezar</small></button></li>); })}</ul></div>}
    </section>
  );
}

function MoreMenu({ items }: { items: (readonly [string, () => void])[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); root.current?.querySelector("button")?.focus(); } };
    addEventListener("pointerdown", outside); addEventListener("keydown", escape);
    return () => { removeEventListener("pointerdown", outside); removeEventListener("keydown", escape); };
  }, [open]);
  return (
    <div className="menu" ref={root}>
      <button type="button" className="button quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Más <ChevronDown size={18} aria-hidden /></button>
      {open && <ul>{items.map(([label, action]) => <li key={label}><button type="button" onClick={() => { setOpen(false); action(); }}>{label}</button></li>)}</ul>}
    </div>
  );
}
