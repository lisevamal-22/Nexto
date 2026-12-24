"use client";
import { useRef, useState } from "react";
import { CompanionSettings } from "@/components/companion/CompanionSettings";
import { HabitSettings } from "@/components/habits/HabitSettings";
import { MemorySection } from "@/components/MemorySection";
import { dayOf } from "@/domain/dates";
import { canUndo } from "@/domain/changes";
import type { Tone } from "@/domain/types";
import { hasExamples, preferencesOf, useApp } from "@/state/app-store";

const TONES: [Tone, string, string][] = [["adaptive", "Adaptativo", "Decide según lo que cuentes."], ["supportive", "Cercano", "Cálido y con ánimo."], ["direct", "Directo", "Breve y al grano."]];
const when = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function Settings() {
  const { snapshot, log, undo, setTone, deleteExamples, deleteHistory, mode, setHours, setAnalysis, exportCopy, importCopy } = useApp();
  const [asking, setAsking] = useState(false);
  const [copy, setCopy] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { tone, dayStart, dayEnd, aiComments } = preferencesOf(snapshot);
  const download = () => {
    const url = URL.createObjectURL(new Blob([exportCopy()], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: `nexto-${dayOf(new Date())}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="page settings"><h1>Ajustes</h1>
      <fieldset className="tones"><legend>Cómo te habla el asistente</legend>{TONES.map(([value, label, text]) => <label key={value}><input type="radio" name="tono" checked={tone === value} onChange={() => setTone(value)} /><span><strong>{label}</strong>{text}</span></label>)}</fieldset>
      <section><h2>Tu horario</h2><p>Lo uso solo para calcular los huecos libres del calendario. Es una suposición mía hasta que lo cambies.</p>
        <div className="hours"><label>Desde las <input type="time" defaultValue={dayStart} key={`a${dayStart}`} onBlur={(event) => setHours({ dayStart: event.target.value })} /></label><label>hasta las <input type="time" defaultValue={dayEnd} key={`b${dayEnd}`} onBlur={(event) => setHours({ dayEnd: event.target.value })} /></label></div></section>
      <CompanionSettings />
      <HabitSettings />
      <MemorySection />
      <section><h2>Tus datos</h2><p>Todo se guarda solo en este navegador. Si borras sus datos, se pierde. {mode === "ai" ? "Para entenderte, la IA recibe lo que escribes, los últimos mensajes, los títulos y fechas de las tareas relacionadas, los nombres de sus proyectos, los hábitos y rutinas de los que hablas (nombre, frecuencia y si hoy están hechos) y las preferencias que has confirmado. Nunca recibe el resto: ni tus notas, ni tu calendario, ni el historial de tus hábitos, ni tus puntos y logros, ni tu análisis, ni tus otras tareas." : "El asistente está en modo demo y no envía nada fuera."}</p>{hasExamples(snapshot) && <button type="button" className="button" onClick={deleteExamples}>Borrar datos de ejemplo</button>}{Object.keys(snapshot.messages).length > 0 && (asking ? <p className="ask-row">Se borra toda la conversación y no se puede deshacer. <button type="button" className="button" onClick={() => { deleteHistory(); setAsking(false); }}>Borrar conversación</button> <button type="button" className="button quiet" onClick={() => setAsking(false)}>Cancelar</button></p> : <button type="button" className="button" onClick={() => setAsking(true)}>Borrar conversación</button>)}</section>
      {mode === "ai" && <section><h2>Tu análisis y la IA</h2><p>Las cifras, los gráficos y las observaciones se calculan aquí, sin IA. Si lo activas, al preguntarle al asistente por tu progreso la IA recibe solo la pregunta, el periodo y los totales de esa respuesta, sin nombres ni registros, y puede añadir una frase.</p><label className="check"><input type="checkbox" checked={aiComments} onChange={(event) => setAnalysis({ aiComments: event.target.checked })} /> Dejar que la IA comente mis datos</label></section>}
      <section><h2>Copia de seguridad</h2><p>Un archivo con todo lo tuyo, para guardarlo o llevarlo a otro navegador. No va cifrado, así que guárdalo en un sitio tuyo.</p>
        {copy === null ? <div className="choices"><button type="button" className="button" onClick={download}>Descargar una copia</button><button type="button" className="button" onClick={() => picker.current?.click()}>Recuperar desde un archivo</button></div>
          : <div className="item-ask"><p>Lo que hay ahora en Nexto se cambia entero por lo de ese archivo. No se puede deshacer.</p><div className="choices"><button type="button" className="button primary" onClick={() => { void importCopy(copy); setCopy(null); }}>Cambiar mis datos</button><button type="button" className="button" onClick={() => setCopy(null)}>Dejar los que tengo</button></div></div>}
        <input ref={picker} type="file" accept="application/json,.json" hidden onChange={async (event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) setCopy(await file.text()); }} /></section>
      <section><h2>Registro de cambios</h2>{log.length ? <ol className="rows log">{log.slice(0, 100).map((entry) => <li key={entry.id}><span>{entry.summary}<small>{entry.actor === "assistant" ? "Asistente" : "Tú"}, {when.format(new Date(entry.at))}. {entry.why}</small></span>{entry.undone ? <small>Deshecho</small> : canUndo(snapshot, entry) ? <button type="button" className="button" onClick={() => undo(entry.id)}>Deshacer</button> : <small>Hay cambios posteriores</small>}</li>)}</ol> : <p className="muted">Aquí verás cada cambio, por qué se hizo y cómo deshacerlo.</p>}</section>
    </div>
  );
}
