"use client";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { RhythmFacts } from "../views";
import { DeleteForever } from "@/components/DeleteForever";
import { DateField, TextField } from "@/components/fields";
import { dayText, HabitActions, LEVEL_TEXT, LEVELS } from "@/components/habits/HabitActions";
import { CalendarLegend, HabitCalendar } from "@/components/habits/HabitCalendar";
import { habitFacts } from "@/components/habits/HabitRow";
import { ReminderEditor } from "@/components/habits/ReminderEditor";
import { SlotForm } from "@/components/habits/SlotForm";
import { RuleEditor } from "@/components/habits/RuleEditor";
import { ProjectMark, SHAPE_NAME, TONE_NAME } from "@/components/ProjectMark";
import { useNow } from "@/components/useNow";
import { clock, addDays, dayOf, duration, longDay, relativeDay } from "@/domain/dates";
import { historyOf, isTreatment, logOn, pausedOn, planAt, routinesWith } from "@/domain/habits";
import { capitalize } from "@/domain/text";
import { CATEGORIES, SHAPES, TONES, type Category, type Energy, type Habit, type HabitInput, type Shape, type ShapeTone, type Versions } from "@/domain/types";
import { useApp } from "@/state/app-store";

export default function HabitPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const app = useApp();
  const now = useNow();
  const habit = app.snapshot.habits[id];
  const [pausing, setPausing] = useState(false);
  if (!habit) return <div className="page notice"><h1>Este hábito ya no existe.</h1><p><Link href="/habitos">Volver a Hábitos</Link></p></div>;
  const today = dayOf(now), history = historyOf(app.snapshot.habitLogs, id), resting = pausedOn(habit, today), active = habit.status === "active";
  return (
    <div className="page sheet habit-page" key={id}>
      <nav className="crumbs" aria-label="Dónde estás"><Link href="/habitos"><ArrowLeft size={18} aria-hidden /> Hábitos</Link></nav>
      <div className="project-title"><ProjectMark project={habit} size={44} /><h1><TextField aria-label="Nombre del hábito" required maxLength={120} value={habit.name} onSave={(name) => app.editHabit(id, { name }, "Cambiaste el nombre")} /></h1></div>
      <div className="sheet-status">{!active ? <><p><strong>Archivado</strong></p><button type="button" className="button" onClick={() => app.restoreHabit(id)}>Recuperar</button><DeleteForever id={id} name={habit.name} kind="habit" onDone={() => router.push("/habitos?vista=todos")} /></>
        : resting ? <><p><strong>{habitFacts(habit, app.snapshot, now)[1]}</strong></p><button type="button" className="button" onClick={() => app.resumeHabit(id)}>Retomar</button></>
        : <p className="facts">{habitFacts(habit, app.snapshot, now, true).map((fact) => <span key={fact}>{fact}</span>)}</p>}</div>
      {active && !resting && <section className="habit-today"><h2 className="sr-only">Hoy</h2><HabitActions habit={habit} now={now} full />{habit.versions && <dl className="versions">{LEVELS.map((level) => <div key={level}><dt>{LEVEL_TEXT[level]}</dt><dd>{habit.versions![level]}</dd></div>)}</dl>}</section>}
      {active && <OtherDay habit={habit} today={today} />}
      <section><h2>Últimas semanas</h2><div className="rhythm-body"><div><HabitCalendar habit={habit} logs={app.snapshot.habitLogs} today={today} /><CalendarLegend /></div><div><RhythmFacts habit={habit} now={now} /></div></div></section>
      <section><h2>Frecuencia</h2><RuleEditor rule={planAt(habit, today).rule} onSave={(rule) => app.setHabitPlan(id, { rule })} />{habit.plans.length > 1 && <p className="hint">Los cambios valen desde el día en que los haces. Las semanas anteriores se leen con lo que tenías entonces.</p>}</section>
      <History habit={habit} today={today} />
      <details className="fold details"><summary>Detalles</summary><Details habit={habit} today={today} /></details>
      {active && !resting && (pausing ? <div className="item-ask"><p>¿Hasta cuándo descansa?</p><div className="choices"><button type="button" className="button" onClick={() => { app.pauseHabit(id, addDays(today, 7)); setPausing(false); }}>Una semana</button><button type="button" className="button" onClick={() => { app.pauseHabit(id, null); setPausing(false); }}>Hasta que yo diga</button><label>Hasta el <DateField min={addDays(today, 1)} value={null} onChange={(day) => { if (day) { app.pauseHabit(id, day); setPausing(false); } }} /></label></div></div>
        : <button type="button" className="button quiet" onClick={() => setPausing(true)}>Ponerlo en pausa</button>)}
      {active && <button type="button" className="button quiet" onClick={() => app.archiveHabit(id)}>Archivar</button>}
    </div>
  );
}

function OtherDay({ habit, today }: { habit: Habit; today: string }) {
  const { logHabit, snapshot } = useApp();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState<string | null>(addDays(today, -1));
  const [amount, setAmount] = useState("");
  if (!open) return <button type="button" className="text-button other-day" onClick={() => setOpen(true)}>Lo hice otro día</button>;
  const measure = day ? planAt(habit, day).measure : null;
  const save = (input: HabitInput) => { if (day) logHabit(habit.id, input, day); setOpen(false); };
  return (
    <form className="when other-day" onSubmit={(event) => { event.preventDefault(); const value = Number(amount.replace(",", ".")); save(measure && value > 0 ? { do: "add", amount: value } : { do: "done" }); }}>
      <label>¿Qué día? <input type="date" required max={today} value={day ?? ""} onChange={(event) => setDay(event.target.value || null)} /></label>
      {measure && <label>{capitalize(measure.unit)}, si quieres <input type="number" min={0} step="any" className="number" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>}
      <button type="submit" className="button primary" disabled={!day || day > today}>Apuntarlo</button><button type="button" className="button quiet" onClick={() => setOpen(false)}>Cancelar</button>
      {day && logOn(snapshot.habitLogs, habit.id, day) && <p className="hint">Ese día ya tiene algo apuntado: {dayText(habit, logOn(snapshot.habitLogs, habit.id, day)).toLowerCase()}.</p>}
    </form>
  );
}

function History({ habit, today }: { habit: Habit; today: string }) {
  const { snapshot, logHabit } = useApp();
  const [limit, setLimit] = useState(7);
  const history = historyOf(snapshot.habitLogs, habit.id).toReversed();
  return (
    <section><h2>Historial</h2>
      {history.length ? <ul className="rows">{history.slice(0, limit).map((log) => <li key={log.id}><span>{capitalize(relativeDay(log.day, today))}<small>{dayText(habit, log)}</small></span><span className="row-tools">{log.state === "partial" && <button type="button" className="text-button" aria-label={`Dar por hecho ${longDay(log.day)}`} onClick={() => logHabit(habit.id, { do: "enough" }, log.day)}>Darlo por hecho</button>}<button type="button" className="text-button" aria-label={`Quitar ${longDay(log.day)}`} onClick={() => logHabit(habit.id, { do: "clear" }, log.day)}>Quitar</button></span></li>)}</ul> : <p className="muted">Aquí se irá guardando cada vez que lo hagas.</p>}
      {history.length > limit && <button type="button" className="button quiet more" onClick={() => setLimit(limit + 30)}>Ver más</button>}
    </section>
  );
}

const WAYS = [["simple", "Sí o no"], ["measure", "Con una cantidad"], ["versions", "Con tres versiones"]] as const;
const UNITS = ["minutos", "páginas", "vasos", "ml", "veces", "km"];
function Way({ habit, today }: { habit: Habit; today: string }) {
  const { setHabitPlan, setVersions, suggestVersions, thinking } = useApp();
  const { measure } = planAt(habit, today);
  const saved = measure ? "measure" : habit.versions ? "versions" : "simple";
  const [way, setWay] = useState<(typeof WAYS)[number][0]>(saved);
  const [target, setTarget] = useState(String(measure?.target ?? 10)), [unit, setUnit] = useState(measure?.unit ?? "minutos");
  const [draft, setDraft] = useState<Versions>(habit.versions ?? { min: "", mid: "", full: "" });
  const choose = (next: typeof way) => { setWay(next); if (next === "simple" && saved !== "simple") { if (measure) setHabitPlan(habit.id, { measure: null }); else setVersions(habit.id, null); } };
  const amount = Number(target.replace(",", "."));
  return (
    <section><h3>Cómo se hace</h3>
      <label className="select"><span className="sr-only">Cómo se hace</span><select value={way} onChange={(event) => choose(event.target.value as typeof way)}>{WAYS.filter(([key]) => key !== "versions" || !isTreatment(habit.name)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      {way === "measure" && <form className="repeat" onSubmit={(event) => { event.preventDefault(); if (amount > 0 && unit.trim()) setHabitPlan(habit.id, { measure: { target: amount, unit: unit.trim() } }); }}><label>Al día <input type="number" min={0} step="any" className="number" value={target} onChange={(event) => setTarget(event.target.value)} /></label><label><span className="sr-only">Unidad</span><input list="unidades" maxLength={20} value={unit} onChange={(event) => setUnit(event.target.value)} /><datalist id="unidades">{UNITS.map((name) => <option key={name} value={name} />)}</datalist></label><button type="submit" className="button" disabled={!(amount > 0) || !unit.trim()}>Guardar la cantidad</button></form>}
      {way === "versions" && <form className="version-fields" onSubmit={(event) => { event.preventDefault(); if (LEVELS.every((level) => draft[level].trim())) setVersions(habit.id, { min: draft.min.trim(), mid: draft.mid.trim(), full: draft.full.trim() }); }}>
        <p className="hint">Cualquiera de las tres cuenta como hecho.</p>
        {LEVELS.map((level) => <label key={level}><span>{LEVEL_TEXT[level]}</span><input value={draft[level]} maxLength={120} placeholder={{ min: "Lo más pequeño que ya vale", mid: "Un rato corto", full: "Un buen día" }[level]} onChange={(event) => setDraft({ ...draft, [level]: event.target.value })} /></label>)}
        <div className="choices"><button type="submit" className="button" disabled={!LEVELS.every((level) => draft[level].trim())}>Guardar versiones</button><button type="button" className="button quiet" disabled={thinking} onClick={async () => { const idea = await suggestVersions(habit.id); if (idea) setDraft(idea); }}>{thinking ? "Pensando…" : "Proponme unas"}</button></div></form>}
    </section>
  );
}

function Details({ habit, today }: { habit: Habit; today: string }) {
  const app = useApp();
  const { id } = habit;
  const edit = (patch: Partial<Habit>, what: string) => app.editHabit(id, patch, what);
  const routines = routinesWith(app.snapshot.routines, id);
  const blocks = Object.values(app.snapshot.blocks).filter((block) => block.habitId === id && block.day >= today).sort((a, b) => a.day.localeCompare(b.day));
  const [adding, setAdding] = useState(false);
  return (
    <div className="sheet-details">
      <Way habit={habit} today={today} />
      <section><h3>Aviso</h3><ReminderEditor reminder={habit.reminder} suggested={habit.time ?? undefined} onSave={(reminder) => edit({ reminder }, reminder ? "Pusiste un aviso" : "Quitaste el aviso")} /></section>
      <section><h3>Reservar un rato</h3>
        {blocks.length > 0 && <ul>{blocks.map((block) => <li key={block.id} className="inline-actions"><span>{capitalize(relativeDay(block.day, today))}{block.start ? ` a las ${clock(block.start)}` : ""}, {duration(block.minutes)}</span><button type="button" className="text-button" onClick={() => app.unschedule(block.id)}>Quitar</button></li>)}</ul>}
        {adding ? <SlotForm today={today} slot={{ day: today, start: habit.time, minutes: 30 }} label="Reservar" onSave={(slot) => { app.reserveHabit(id, slot); setAdding(false); }} onCancel={() => setAdding(false)} />
          : <button type="button" className="text-button" onClick={() => setAdding(true)}>{blocks.length ? "Reservar otro" : "Elegir día y hora"}</button>}
        <p className="hint">Sin esto, el hábito no ocupa sitio en el calendario.</p></section>
      {routines.length > 0 && <section><h3>Está en</h3><p className="inline-actions">{routines.map((routine) => <Link key={routine.id} href={`/habitos/rutina/${routine.id}`}>{routine.name}</Link>)}</p></section>}
      <div className="field"><label htmlFor="hora">Mejor hora</label><div><input id="hora" type="time" defaultValue={habit.time ?? ""} key={habit.time} onBlur={(event) => { const time = event.target.value || null; if (time !== habit.time) edit({ time }, "Cambiaste la hora preferida"); }} /><small>Es una pista, no una cita.</small></div></div>
      <div className="field"><label htmlFor="descripcion">Para qué</label><TextField id="descripcion" maxLength={300} value={habit.description} onSave={(description) => edit({ description }, "Cambiaste la descripción")} /></div>
      <div className="field"><label htmlFor="area">Área</label><span className="select"><select id="area" value={habit.category} onChange={(event) => edit({ category: event.target.value as Category }, "Cambiaste el área")}>{CATEGORIES.map((name) => <option key={name}>{name}</option>)}</select></span></div>
      <div className="field"><label htmlFor="esfuerzo">Esfuerzo</label><span className="select"><select id="esfuerzo" value={habit.effort} onChange={(event) => edit({ effort: event.target.value as Energy }, "Cambiaste el esfuerzo")}><option value="low">Poco</option><option value="medium">Medio</option><option value="high">Mucho</option></select></span></div>
      <div className="field"><label htmlFor="forma">Símbolo</label><div><span className="select"><select id="forma" value={habit.shape} onChange={(event) => edit({ shape: event.target.value as Shape }, "Cambiaste el símbolo")}>{SHAPES.map((shape) => <option key={shape} value={shape}>{SHAPE_NAME[shape]}</option>)}</select></span> <span className="select"><select aria-label="Tono" value={habit.tone} onChange={(event) => edit({ tone: event.target.value as ShapeTone }, "Cambiaste el tono")}>{TONES.map((tone) => <option key={tone} value={tone}>{TONE_NAME[tone]}</option>)}</select></span></div></div>
      <div className="field"><label htmlFor="notas">Notas</label><TextField id="notas" multiline maxLength={4000} value={habit.notes} onSave={(notes) => edit({ notes }, "Cambiaste las notas")} /></div>
    </div>
  );
}
