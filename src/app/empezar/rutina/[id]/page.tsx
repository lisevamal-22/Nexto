"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Companion } from "@/components/companion/Companion";
import { HabitStep } from "@/components/habits/HabitStep";
import { dayOf } from "@/domain/dates";
import { routineDay } from "@/domain/habits";
import { preferencesOf, useApp } from "@/state/app-store";

const things = (count: number) => (count === 1 ? "una cosa" : `${count} cosas`);
/** A routine, one habit at a time. Leaving at any point is fine: everything is already saved. */
export default function StartRoutine() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { snapshot, finishRoutine } = useApp();
  const routine = snapshot.routines[id];
  const [passed, setPassed] = useState<string[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const day = routine && routineDay(routine, snapshot, dayOf(new Date()));
  const current = day?.closed ? undefined : day?.pending.find((habit) => !passed.includes(habit.id));
  useEffect(() => { heading.current?.focus(); }, [current?.id, day?.closed]);
  if (!routine || !day || routine.status === "archived" || !day.habits.length) return <div className="focus"><div className="focus-body"><h1 ref={heading} tabIndex={-1}>{routine ? "Esta rutina todavía no tiene pasos." : "Esta rutina ya no existe."}</h1><div className="focus-actions"><Link className="button primary large" href={routine ? `/habitos/rutina/${id}` : "/habitos"}>{routine ? "Ponerle el primero" : "Ir a Hábitos"}</Link></div></div></div>;
  if (!current) {
    const full = day.total > 0 && day.done === day.total, waiting = !day.closed && passed.some((item) => day.pending.some((habit) => habit.id === item));
    return (
      <div className="focus focus-celebrate"><div className="focus-body"><Companion place="petDone" sizes="270px" moment={full ? "routine" : day.done ? "partial" : "skipped"} />
        <h1 ref={heading} tabIndex={-1}>{full ? "Rutina completa." : day.done ? "Hasta aquí está bien." : "Hoy la dejamos descansar."}</h1>
        <p>{full ? `«${routine.name}», de principio a fin.` : day.done ? `Has hecho ${day.done} de ${day.total} pasos de «${routine.name}». Eso también cuenta.` : "Estará aquí cuando te apetezca."}</p>
        <div className="focus-actions"><button type="button" className="button primary large" onClick={() => { if (!full && !day.closed) finishRoutine(id); router.push("/"); }}>{full || day.closed ? "Volver a Inicio" : "Terminar por hoy"}</button>{waiting && <button type="button" className="button large" onClick={() => setPassed([])}>Volver a lo que salté</button>}</div></div></div>
    );
  }
  return (
    <div className="focus"><Link className="button quiet focus-close" href="/habitos"><X size={20} aria-hidden /> Salir</Link>
      <div className="focus-body"><p className="focus-task">{routine.name}{day.done > 0 ? `. Llevas ${things(day.done)}` : ""}</p><h1 ref={heading} tabIndex={-1}>{current.name}</h1>
        <HabitStep key={current.id} habit={current} small={preferencesOf(snapshot).energy === "low"} onDone={(what) => { if (what === "partial") setPassed([...passed, current.id]); }} onSkip={() => setPassed([...passed, current.id])} />
        <button type="button" className="text-button end-routine" onClick={() => finishRoutine(id, undefined, true)}>Terminar por hoy</button></div></div>
  );
}
