"use client";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { DeleteForever } from "@/components/DeleteForever";
import { TextField } from "@/components/fields";
import { ReminderEditor } from "@/components/habits/ReminderEditor";
import { RoutineToday, routineWhen } from "@/components/habits/RoutineCard";
import { DaysPicker } from "@/components/habits/RuleEditor";
import { useNow } from "@/components/useNow";
import { dayOf } from "@/domain/dates";
import { isRoutineDay, ruleOf, ruleText } from "@/domain/habits";
import type { DayPart, Routine } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { followers } from "@/state/habits";

export default function RoutinePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { snapshot, editRoutine } = useApp();
  const now = useNow();
  const routine = snapshot.routines[id];
  const [editing, setEditing] = useState(false);
  if (!routine) return <div className="page notice"><h1>Esta rutina ya no existe.</h1><p><Link href="/habitos?vista=rutinas">Volver a Rutinas</Link></p></div>;
  const today = isRoutineDay(routine, dayOf(now)), empty = !routine.habitIds.length;
  return (
    <div className="page sheet" key={id}>
      <nav className="crumbs" aria-label="Dónde estás"><Link href="/habitos?vista=rutinas"><ArrowLeft size={18} aria-hidden /> Rutinas</Link></nav>
      <h1><TextField aria-label="Nombre de la rutina" required maxLength={80} value={routine.name} onSave={(name) => editRoutine(id, { name }, "Cambiaste el nombre")} /></h1>
      <div className="sheet-status">{routine.status === "archived" ? <><p><strong>Archivada</strong></p><button type="button" className="button" onClick={() => editRoutine(id, { status: "active" }, "Recuperaste la rutina", "Recuperada.")}>Recuperar</button><DeleteForever id={id} name={routine.name} kind="routine" onDone={() => router.push("/habitos?vista=rutinas")} /></>
        : routine.status === "paused" ? <><p><strong>En pausa</strong></p><button type="button" className="button" onClick={() => editRoutine(id, { status: "active" }, "Retomaste la rutina", "Activa otra vez.")}>Retomar</button></>
        : <p className="facts"><span>{routineWhen(routine)}</span><span>{ruleText(ruleOf({ kind: "weekdays", days: routine.days }))}</span></p>}</div>
      <section><div className="section-head"><h2>{today ? "Hoy" : "Hábitos"}</h2>{!empty && <button type="button" className="text-button" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? "Listo" : "Ordenar o sacar"}</button>}</div>
        {!today && routine.status === "active" && !empty && <p className="muted">Hoy no es uno de sus días, pero puedes apuntar lo que hagas.</p>}
        {empty ? <p className="muted">Escribe lo primero que haces, por pequeño que sea.</p> : <RoutineToday routine={routine} now={now} editing={editing} />}
        {routine.status !== "archived" && <AddStep routine={routine} />}</section>
      <details className="fold details"><summary>Detalles</summary><div className="sheet-details">
        <Days key={routine.days.join()} routine={routine} today={dayOf(now)} />
        <div className="field"><label htmlFor="momento">Momento</label><span className="select"><select id="momento" value={routine.part ?? ""} onChange={(event) => editRoutine(id, { part: (event.target.value || null) as DayPart | null }, "Cambiaste el momento")}><option value="morning">Por la mañana</option><option value="afternoon">Por la tarde</option><option value="evening">Por la noche</option><option value="">A cualquier hora</option></select></span></div>
        <div className="field"><label htmlFor="hora">Hora, si quieres</label><div><input id="hora" type="time" defaultValue={routine.time ?? ""} key={routine.time} onBlur={(event) => { const time = event.target.value || null; if (time !== routine.time) editRoutine(id, { time }, "Cambiaste la hora"); }} /><small>Con hora, aparece en la semana del calendario.</small></div></div>
        <section><h3>Aviso</h3><ReminderEditor reminder={routine.reminder} suggested={routine.time ?? undefined} onSave={(reminder) => editRoutine(id, { reminder }, reminder ? "Pusiste un aviso" : "Quitaste el aviso")} /></section>
      </div></details>
      {routine.status === "active" && <button type="button" className="button quiet" onClick={() => editRoutine(id, { status: "paused" }, "Pusiste en pausa la rutina", "En pausa. Sus hábitos siguen igual.")}>Ponerla en pausa</button>}
      {routine.status !== "archived" && <button type="button" className="button quiet" onClick={() => editRoutine(id, { status: "archived" }, "Archivaste la rutina", "Archivada. Sus hábitos siguen igual.")}>Archivar</button>}
    </div>
  );
}

function AddStep({ routine }: { routine: Routine }) {
  const { snapshot, addRoutineStep } = useApp();
  const [name, setName] = useState("");
  const others = Object.values(snapshot.habits).filter((habit) => habit.status === "active" && !routine.habitIds.includes(habit.id)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="add-step">
      <form className="quick" onSubmit={(event) => { event.preventDefault(); if (name.trim()) addRoutineStep(routine.id, { name }); setName(""); }}><div className="quick-row"><input aria-label="Paso nuevo de la rutina" placeholder="Añadir un paso" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} /><button type="submit" className="button" disabled={!name.trim()}>Añadir</button></div></form>
      {others.length > 0 && <label className="select"><span className="sr-only">Añadir un hábito que ya tienes</span><select value="" onChange={(event) => event.target.value && addRoutineStep(routine.id, { id: event.target.value })}><option value="">O un hábito que ya tienes</option>{others.map((habit) => <option key={habit.id} value={habit.id}>{habit.name}</option>)}</select></label>}
    </div>
  );
}
function Days({ routine, today }: { routine: Routine; today: string }) {
  const { snapshot, setRoutineDays } = useApp();
  const [days, setDays] = useState(routine.days);
  const changed = [...days].sort().join() !== [...routine.days].sort().join(), same = followers(routine, snapshot.habits, today);
  return (
    <section><h3>Días</h3><DaysPicker label="Días de la rutina" days={days} onChange={setDays} />
      {changed && days.length > 0 && <div className="item-ask"><p>{same.length ? `¿Cambio también los días de ${new Intl.ListFormat("es-ES").format(same.map((habit) => `«${habit.name}»`))}?` : "¿Guardo estos días?"}</p><div className="choices">{same.length > 0 && <button type="button" className="button" onClick={() => setRoutineDays(routine.id, days, true)}>Sí, la rutina y sus hábitos</button>}<button type="button" className="button" onClick={() => setRoutineDays(routine.id, days, false)}>{same.length ? "Solo la rutina" : "Guardar"}</button><button type="button" className="button quiet" onClick={() => setDays(routine.days)}>Dejarlo igual</button></div></div>}</section>
  );
}
