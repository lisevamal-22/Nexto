"use client";
import { canUndo } from "@/domain/changes";
import type { Tone } from "@/domain/types";
import { hasExamples, preferencesOf, useApp } from "@/state/app-store";

const TONES: [Tone, string, string][] = [["adaptive", "Adaptativo", "Decide según lo que cuentes."], ["supportive", "Cercano", "Cálido y con ánimo."], ["direct", "Directo", "Breve y al grano."]];
const when = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function Settings() {
  const { snapshot, log, undo, setTone, deleteExamples, mode } = useApp();
  const { tone } = preferencesOf(snapshot);
  return (
    <div className="page settings"><h1>Ajustes</h1>
      <fieldset className="tones"><legend>Cómo te habla el asistente</legend>{TONES.map(([value, label, text]) => <label key={value}><input type="radio" name="tono" checked={tone === value} onChange={() => setTone(value)} /><span><strong>{label}</strong>{text}</span></label>)}</fieldset>
      <section><h2>Tus datos</h2><p>Todo se guarda solo en este navegador. Si borras sus datos, se pierde. {mode === "ai" ? "Lo que escribes en Desbloquear se envía a la IA para ordenarlo." : "El asistente está en modo demo y no envía nada fuera."}</p>{hasExamples(snapshot) && <button type="button" className="button" onClick={deleteExamples}>Borrar datos de ejemplo</button>}</section>
      <section><h2>Registro de cambios</h2>{log.length ? <ol className="rows log">{log.map((entry) => <li key={entry.id}><span>{entry.summary}<small>{entry.actor === "assistant" ? "Asistente" : "Tú"}, {when.format(new Date(entry.at))}. {entry.why}</small></span>{entry.undone ? <small>Deshecho</small> : canUndo(snapshot, entry) ? <button type="button" className="button" onClick={() => undo(entry.id)}>Deshacer</button> : <small>Hay cambios posteriores</small>}</li>)}</ol> : <p className="muted">Aquí verás cada cambio, por qué se hizo y cómo deshacerlo.</p>}</section>
    </div>
  );
}
