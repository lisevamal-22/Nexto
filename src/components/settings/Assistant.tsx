"use client";
import Link from "next/link";
import { useState } from "react";
import { ALONE, ALWAYS_ASKS, NEVER_ALONE } from "@/domain/autonomy";
import { clock, dayOf } from "@/domain/dates";
import { isOver, untilText } from "@/domain/for-now";
import { planAt, ruleText } from "@/domain/habits";
import { memoryText, observe } from "@/domain/patterns";
import { hrefOf, daysText } from "@/domain/settings";
import { useApp } from "@/state/app-store";
import { Check, More, Options, Setting, Switch, usePreferences } from "./parts";

export function AssistantSettings() {
  const { configure, mode } = useApp(), { askFirst } = usePreferences();
  return (
    <>
      <Setting id="tono"><Options name="tone" label="Cómo te habla" options={[["adaptive", "Adaptativo", <>Se ajusta a lo que cuentes. <q>Entendido. Empezamos por algo de dos minutos.</q></>], ["supportive", "Cercano", <>Cálido y con ánimo. <q>Normal que cueste. Solo esto, y paramos cuando quieras.</q></>], ["direct", "Directo", <>Breve y al grano. <q>Abre el documento. Dos minutos.</q></>]]} /></Setting>
      <Switch id="alternativas" name="othersInView" />
      <Switch id="minutos" name="showMinutes" />
      <Switch id="limites" name="useDeadlines" />
      <Switch id="hilo" name="useProject" />
      <Setting id="permisos">
          <div className="permits"><div><h3>Lo hace y puedes deshacer</h3><ul>{ALONE.map(({ key, text }) => <li key={key}><span>{text}</span><label className="check"><input type="checkbox" checked={askFirst.includes(key)} aria-label={`Pregúntame antes: ${text}`} onChange={(event) => configure({ askFirst: event.target.checked ? [...askFirst, key] : askFirst.filter((item) => item !== key) })} /> <span>Pregúntame antes</span></label></li>)}</ul></div>
            <details className="memory-group"><summary>Te pregunta antes, siempre</summary><ul>{ALWAYS_ASKS.map((text) => <li key={text}><span>{text}</span></li>)}</ul></details></div>
          <p>{NEVER_ALONE}</p></Setting>
      <Memory />
      <More>
        <Switch id="comentarios" name="aiComments" note={mode === "demo" ? "Ahora no hay IA conectada, así que no cambia nada." : undefined} />
        <Setting id="acceso"><Access /></Setting>
      </More>
    </>
  );
}

/** A lock for one's own installation. Without it, whoever found the address could spend the key. */
function Access() {
  const { mode, aiCode, openAi, closeAi } = useApp(), [code, setCode] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false);
  if (aiCode === "none") return <p className="muted">Aquí no hace falta ninguno.</p>;
  if (aiCode === "account") return mode === "ai" ? <p role="status">La IA está abierta con tu cuenta. No hace falta ningún código.</p> : <><p>Aquí la IA se abre con tu cuenta, sin código.</p><Link className="button" href="/cuenta">Entrar</Link></>;
  if (aiCode === "given") return <><p role="status">La IA está abierta en este navegador. El permiso dura un mes.</p><button type="button" className="button" onClick={() => void closeAi()}>Cerrarla aquí</button></>;
  return <form className="access" onSubmit={async (event) => { event.preventDefault(); setBusy(true); setProblem(await openAi(code.trim()) ?? ""); setBusy(false); }}>
    <label htmlFor="codigo-ia">Escribe el código para usar la IA en este navegador</label>
    <div className="choices"><input id="codigo-ia" className="text-field" type="password" autoComplete="current-password" required maxLength={200} value={code} aria-describedby={problem ? "codigo-ia-error" : undefined} aria-invalid={problem ? true : undefined} onChange={(event) => { setCode(event.target.value); setProblem(""); }} /><button type="submit" className="button primary" disabled={busy}>{busy ? "Comprobando…" : "Abrir la IA"}</button></div>
    {problem && <p id="codigo-ia-error" className="composer-error" role="alert">{problem}</p>}
    <p className="hint">Mientras tanto, el asistente sigue en modo demo. Es un cierre para tu propia instalación, no una cuenta.</p></form>;
}

/** All that is used about the user, where it comes from and whether the model gets it. */
function Memory() {
  const { snapshot, acceptPattern, editMemory, forget, useMemory: use, configure } = useApp(), preferences = usePreferences();
  const { keptPrivate, detectPatterns, workDays, dayStart, dayEnd } = preferences, kept = new Set(keptPrivate);
  const known = Object.values(snapshot.memories).filter((memory) => memory.status === "accepted"), today = dayOf(new Date()), noticed = detectPatterns ? observe(snapshot) : [];
  const projects = Object.values(snapshot.projects).filter((project) => project.status === "active"), habits = Object.values(snapshot.habits).filter((habit) => habit.status === "active"), routines = Object.values(snapshot.routines).filter((routine) => routine.status === "active");
  const share = (id: string, name: string) => <label className="check"><input type="checkbox" checked={!kept.has(id)} aria-label={`La IA puede ver «${name}»`} onChange={(event) => configure({ keptPrivate: event.target.checked ? keptPrivate.filter((item) => item !== id) : [...keptPrivate, id] })} /> <span>La IA puede verlo</span></label>;
  const fold = (title: string, count: number, body: React.ReactNode) => count > 0 && <details className="memory-group"><summary>{title}</summary>{body}</details>;
  return (
    <Setting id="memoria">
      <h3>Lo que me has dicho o aceptado</h3>
      {known.length ? <ul className="rows">{known.map((memory) => { const { text, use: what } = memoryText(memory.id, memory.value); return (
        <li key={memory.id}><span>{text}<small>{memory.source === "said" ? "Me lo dijiste tú." : "Lo noté y lo aceptaste."} {memory.until && isOver(memory, today) ? "Ya ha pasado, así que ni lo uso ni lo envío." : memory.off ? "Ahora no lo uso ni lo envío." : `${what} ${memory.until ? `${untilText(memory.until, today)}. ` : ""}La IA lo recibe con cada mensaje tuyo.`}</small></span>
          <span className="row-tools">{memory.id === "daypart" && <label className="select"><span className="sr-only">Momento del día</span><select value={String(memory.value)} onChange={(event) => editMemory(memory.id, event.target.value)}><option value="morning">Mañana</option><option value="afternoon">Tarde</option><option value="evening">Noche</option></select></label>}
            {memory.id.startsWith("duration:") && <input key={memory.value} type="number" min={1} max={480} aria-label="Minutos" defaultValue={Number(memory.value)} onBlur={(event) => { const value = Math.round(Number(event.target.value)); if (value >= 1 && value <= 480 && value !== memory.value) editMemory(memory.id, value); }} />}
            <button type="button" className="button" onClick={() => use(memory.id, !!memory.off)}>{memory.off ? "Volver a usarlo" : "Dejar de usarlo"}</button><button type="button" className="button" onClick={() => forget(memory.id)}>Olvidar</button></span></li>); })}</ul>
        : <p className="muted">Nada todavía. Puedes contármelo hablando, por ejemplo «me concentro mejor por la mañana».</p>}
      <h3>Lo que he notado, sin confirmar</h3>
      {noticed.length ? <ul className="rows">{noticed.map((pattern) => { const { text, use: what } = memoryText(pattern.key, pattern.value); return (
        <li key={pattern.key}><span>{text}<small>{pattern.key.startsWith("category:") ? `Lo has cambiado así ${pattern.events} veces.` : `Lo he visto en ${pattern.events} avances.`} {pattern.active ? what : "Todavía no lo uso. ¿Lo tengo en cuenta?"} La IA no lo recibe.</small></span>
          <span className="row-tools">{!pattern.active && <button type="button" className="button" onClick={() => acceptPattern(pattern)}>Sí</button>}<button type="button" className="button" onClick={() => forget(pattern.key)}>{pattern.active ? "No lo uses" : "No"}</button></span></li>); })}</ul>
        : <p className="muted">{detectPatterns ? "Nada todavía. Hacen falta al menos cinco avances reales, y los ejemplos no cuentan." : "Has pedido que no me fije."}</p>}
      <Check name="detectPatterns">Fijarse en patrones de mis avances</Check>
      {fold("Cómo te organizas", 1, <ul className="rows"><li><span>Trabajas {daysText(workDays)}, con el día de {clock(dayStart)} a {clock(dayEnd)}<small>Lo pones tú en Tu tiempo. Lo uso para los huecos y las propuestas. La IA no lo recibe.</small></span><Link className="button" href={hrefOf("dias")}>Cambiarlo</Link></li></ul>)}
      {fold("Proyectos activos", projects.length, <><p>La IA recibe el nombre de un proyecto solo cuando hablas de él o de una de sus tareas.</p><ul className="rows">{projects.map((project) => <li key={project.id}><Link href={`/tareas/proyecto/${project.id}`}>{project.name}</Link>{share(project.id, project.name)}</li>)}</ul></>)}
      {fold("Hábitos y rutinas", habits.length + routines.length, <><p>La IA recibe su nombre, cada cuánto tocan y si hoy están hechos, solo cuando hablas de ellos.</p><ul className="rows">{habits.map((habit) => <li key={habit.id}><Link href={`/habitos/${habit.id}`}>{habit.name}<small>{ruleText(planAt(habit, dayOf(new Date())).rule)}</small></Link>{share(habit.id, habit.name)}</li>)}{routines.map((routine) => <li key={routine.id}><Link href={`/habitos/rutina/${routine.id}`}>{routine.name}<small>Rutina</small></Link>{share(routine.id, routine.name)}</li>)}</ul></>)}
      <p className="muted">No guardo cómo te sientes ni datos de salud como parte de esto. Las observaciones que has guardado o descartado están en <Link href="/analisis?vista=observaciones">Análisis</Link>. La conversación se borra en <Link href={hrefOf("borrar")}>Privacidad y datos</Link>.</p>
    </Setting>
  );
}
