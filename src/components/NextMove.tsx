"use client";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { mergeMoves, rankHabits, type HabitMove, type Move } from "@/domain/habit-moves";
import { activityOf, measureText, planAt } from "@/domain/habits";
import { pressing, rankTasks } from "@/domain/next-move";
import { SCORING } from "@/domain/scoring-config";
import { allStepsDone, isOpen } from "@/domain/progress";
import { currentStep, effortOf } from "@/domain/steps";
import type { Energy, Snapshot } from "@/domain/types";
import { count } from "@/data/usage";
import { preferencesOf, situationOf, useApp } from "@/state/app-store";
import { dayOf, relativeDay } from "@/domain/dates";
import { EnergyCard } from "./EnergyCard";
import { ProjectMark } from "./ProjectMark";
import { useNow } from "./useNow";

/** A long title gets smaller, so the button that starts it stays in sight. */
const isLong = (title: string) => title.length > 50 || undefined;
/** How full the drop is: five minutes are a little water, an hour more than half. The words are always over it. */
const waterFor = (minutes: number) => ({ "--fill": `${Math.round(8 + Math.sqrt(Math.min(minutes, 90) / 60) * 44)}%` }) as CSSProperties;
const ENERGY: [Energy, string][] = [["low", "Baja"], ["medium", "Media"], ["high", "Alta"]];

/** Said on another day. It stays as it was until the user says otherwise. */
function isStale(snapshot: Snapshot): boolean {
  const last = Object.values(snapshot.events).filter((event) => event.type === "energy").reduce((max, event) => (event.createdAt > max ? event.createdAt : max), "");
  return !!last && dayOf(new Date(last)) < dayOf(new Date());
}
export function EnergyPicker() {
  const energy = useApp((state) => preferencesOf(state.snapshot).energy);
  const setEnergy = useApp((state) => state.setEnergy);
  const stale = useApp((state) => preferencesOf(state.snapshot).energy === "low" && isStale(state.snapshot));
  return (
    <fieldset className="energy"><legend>Tu energía ahora</legend>
      <div>{ENERGY.map(([value, label], index) => (
        <label key={value}><input type="radio" name="energia" value={value} checked={energy === value} onChange={() => setEnergy(value)} onClick={() => setEnergy(value)} />
          <span><svg viewBox="0 0 16 14" aria-hidden="true">{[0, 1, 2].map((bar) => <rect key={bar} x={bar * 6} y={9 - bar * 4} width="4" height={5 + bar * 4} opacity={bar <= index ? 1 : 0.25} />)}</svg>{label}</span></label>))}</div>
      {stale && <p className="energy-ask">¿Sigues con energía baja? <button type="button" className="text-button" onClick={() => setEnergy("low")}>Sí</button> <button type="button" className="text-button" onClick={() => setEnergy("medium")}>Estoy mejor</button></p>}
    </fieldset>
  );
}

export function useRanking({ projectId = null, includeLater = false }: { projectId?: string | null; includeLater?: boolean } = {}) {
  const { snapshot, skipped, situation } = useApp();
  const now = useNow();
  return useMemo(() => rankTasks({ tasks: snapshot.tasks, projects: snapshot.projects, blocks: snapshot.blocks, includeLater, events: preferencesOf(snapshot).detectPatterns ? activityOf(snapshot) : [], situation: situationOf({ snapshot, situation }), energy: preferencesOf(snapshot).energy, now: new Date(Math.max(now.getTime(), Date.now())), skipped }).filter((candidate) => !projectId || candidate.task.projectId === projectId), [snapshot, skipped, situation, now, projectId, includeLater]);
}

/** Tasks and habits together, for wherever the question is "what now". */
export function useMoves({ includeLater = false, tasksOnly = false }: { includeLater?: boolean; tasksOnly?: boolean } = {}): Move[] {
  const { snapshot, skipped, situation } = useApp();
  const now = useNow(), tasks = useRanking({ includeLater });
  return useMemo(() => {
    const { energy, detectPatterns, suggestHabits, useDeadlines } = preferencesOf(snapshot), moment = new Date(Math.max(now.getTime(), Date.now()));
    if (tasksOnly || !suggestHabits) return tasks;
    return mergeMoves(tasks, rankHabits({ snapshot, events: detectPatterns ? activityOf(snapshot) : [], energy, now: moment, skipped, situation: situationOf({ snapshot, situation }) }), moment, useDeadlines);
  }, [tasks, snapshot, skipped, situation, now, tasksOnly]);
}

export function NextMove({ taskId = null, projectId = null, quiet = false, tasksOnly = false }: { taskId?: string | null; projectId?: string | null; /** Rescue mode keeps habits out of sight. */ tasksOnly?: boolean; /** Smaller, for pages where it is not the only thing. */ quiet?: boolean }) {
  const app = useApp();
  const router = useRouter();
  const [pinned, setPinned] = useState<string | null>(taskId);
  const [showMore, setShowMore] = useState(false);
  const own = (move: Move) => !projectId || (move.kind === "task" && move.task.projectId === projectId);
  const ranking = useMoves({ tasksOnly: tasksOnly || !!projectId }).filter(own);
  const wider = useMoves({ tasksOnly: tasksOnly || !!projectId, includeLater: true }).filter(own);
  const best = (pinned ? wider.find((move) => move.id === pinned) : undefined) ?? ranking[0];
  const { energy, othersInView, showMinutes, useDeadlines } = preferencesOf(app.snapshot);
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
    const passed = [...app.skipped].some((id) => (!!app.snapshot.tasks[id] && isOpen(app.snapshot.tasks[id])) || !!app.snapshot.habits[id] || !!app.snapshot.routines[id]);
    return (
      <section className="move move-empty" aria-labelledby="siguiente">
        <div className="move-main"><p className="move-label" id="siguiente">Siguiente paso</p><h2>{passed ? "Eso era todo lo que tenía." : "No hay nada esperando."}</h2>
          <p className="move-reason">{passed ? "Puedes descansar, soltar lo que tengas en la cabeza o volver a mirar lo anterior." : "Puedes descansar o soltar lo que tengas en la cabeza."}</p>
          <div className="move-actions"><Link className="button primary" href="/desbloquear">Soltar algo</Link>{passed && <button type="button" className="button" onClick={app.clearSkipped}>Volver a mirarlas</button>}</div></div>
      </section>
    );
  }
  const inView = othersInView && !quiet && !showMore;
  // With little energy, one other thing is enough to choose from.
  const others = (inView ? ranking : wider).filter((move) => move.id !== best.id).slice(0, energy === "low" ? 1 : inView ? 2 : 3);
  // Not counting deadlines must not hide one that cannot be got back.
  const due = useDeadlines || projectId ? null : pressing(app.snapshot.tasks, new Date(), app.snapshot.projects), soon = due && due.id !== best.id && due;
  const leave = (action: () => void) => () => { setPinned(null); setShowMore(false); action(); };
  const more = <>{soon && <p className="move-due"><Link href={`/tareas/${soon.id}`}>{soon.title}</Link> tiene su fecha límite {relativeDay(soon.deadline!, dayOf(new Date()))}.</p>}{(showMore || inView) && others.length > 0 && <div className="move-others"><p>También podrías:</p><ul>{others.map((move) => (
    <li key={move.id}><button type="button" onClick={() => { setPinned(move.id); setShowMore(false); }}><span>{move.kind === "task" ? move.task.title : move.title}</span><small>{move.kind === "task" ? showMinutes ? `${currentStep(move.task).minutes} min para empezar` : effortOf(move.task) : move.routine ? `De «${move.routine.name}»` : "Hábito"}</small></button></li>))}</ul></div>}</>;
  if (best.kind === "habit") return <HabitNext move={best} quiet={quiet} leave={leave} more={more} onMore={others.length && !inView ? () => setShowMore(true) : null} tired={energy === "low"} />;
  const { task } = best;
  const step = currentStep(task);
  const done = task.microactions.filter((micro) => micro.doneAt).length;
  const complete = allStepsDone(task);
  return (
    <section className={quiet ? "move move-quiet" : "move"} aria-labelledby="siguiente">
      <div className="move-main" key={`${task.id}-${step.title}`}>
        <p className="move-label" id="siguiente">Siguiente paso</p>
        <h2 data-long={isLong(step.title)}>{step.title}</h2>
        {step.microId && <p className="move-task">Para <strong>{task.title}</strong>{done > 0 && <span>. Ya llevas {done === 1 ? "un paso hecho" : `${done} pasos hechos`}</span>}</p>}
      </div>
      {showMinutes ? <p className="move-time" style={waterFor(step.minutes)}><strong>{step.minutes}</strong><span>min</span><small>{effortOf(task)}</small></p> : <p className="move-time move-effort" style={waterFor(20)}><small>{effortOf(task)}</small></p>}
      <p className="move-reason">{complete ? "Has hecho todos sus pasos. Quizá ya esté terminada." : best.reason}</p>
      <div className="move-actions">
        {complete ? <button type="button" className="button primary large" onClick={leave(() => app.finish(task.id))}>Darla por terminada</button> : <button type="button" className="button primary large" onClick={() => { count("started"); app.begin(task.id); router.push(`/empezar/${task.id}`); }}>Empezar</button>}
        <button type="button" className="button" disabled={app.thinking} onClick={() => { count("smaller"); setPinned(task.id); void app.makeSmaller(task.id); }}>{app.thinking ? "Pensando…" : "Hazlo más pequeño"}</button>
        <button type="button" className="button" onClick={leave(() => { count("another"); app.skip(task.id); })}>Otra sugerencia</button>
        <MoreMenu items={[
          ...(others.length && !inView ? [["Ver más opciones", () => setShowMore(true)] as const] : []),
          ...(energy !== "low" ? [["Tengo poca energía", () => app.setEnergy("low")] as const] : []),
          ["Ahora no, en unas horas", leave(() => app.postpone(task.id, "later"))], ["Ahora no, mañana", leave(() => app.postpone(task.id, "tomorrow"))],
          ["Ahora no, la semana que viene", leave(() => app.postpone(task.id, "week"))], ["Abrir la tarea", () => router.push(`/tareas/${task.id}`)], ["Descartar", leave(() => app.archive(task.id))],
        ]} />
      </div>
      {more}
    </section>
  );
}

function HabitNext({ move, quiet, leave, more, onMore, tired }: { move: HabitMove; quiet: boolean; leave: (action: () => void) => () => void; more: ReactNode; onMore: (() => void) | null; tired: boolean }) {
  const app = useApp();
  const router = useRouter();
  const { habit, routine } = move;
  const { measure } = planAt(habit, dayOf(new Date()));
  const start = routine ? `/empezar/rutina/${routine.id}` : `/empezar/habito/${habit.id}${move.level ? "?minimo" : ""}`;
  return (
    <section className={quiet ? "move move-quiet" : "move"} aria-labelledby="siguiente">
      <div className="move-main" key={`${move.id}-${move.title}`}>
        <p className="move-label" id="siguiente">Siguiente paso</p>
        <h2 data-long={isLong(move.title)}>{move.title}</h2>
        {(routine || move.level) && <p className="move-task">{move.level ? <>Para <strong>{habit.name}</strong>{routine ? `, de «${routine.name}»` : ""}</> : <>De <strong>{routine!.name}</strong></>}</p>}
      </div>
      <p className="move-time move-habit" style={waterFor(20)}><ProjectMark project={habit} size={72} /><small>{measure ? measureText(measure) : "Hábito"}</small></p>
      <p className="move-reason">{move.reason}</p>
      <div className="move-actions">
        <button type="button" className="button primary large" onClick={() => { count("started"); router.push(start); }}>Empezar</button>
        <button type="button" className="button" onClick={leave(() => app.logHabit(habit.id, { do: "done", level: move.level }))}>Ya lo he hecho</button>
        <button type="button" className="button" onClick={leave(() => { count("another"); app.skip(move.id); })}>Otra sugerencia</button>
        <MoreMenu items={[...(onMore ? [["Ver más opciones", onMore] as const] : []), ...(tired ? [] : [["Tengo poca energía", () => app.setEnergy("low")] as const]), ["Hoy no", leave(() => app.logHabit(habit.id, { do: "skip" }))], ["Abrir el hábito", () => router.push(`/habitos/${habit.id}`)]]} />
      </div>
      {more}
    </section>
  );
}

function MoreMenu({ items }: { items: (readonly [string, () => void])[] }) {
  const [open, setOpen] = useState(false), [asking, setAsking] = useState(false);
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
      {open && <ul>{items.map(([label, action]) => <li key={label}><button type="button" onClick={() => { setOpen(false); action(); }}>{label}</button></li>)}<li><button type="button" onClick={() => { setOpen(false); setAsking(true); }}>Cambiar mi energía</button></li></ul>}
      {asking && <EnergyCard leave="Dejarla como está" onClose={() => setAsking(false)} />}
    </div>
  );
}
