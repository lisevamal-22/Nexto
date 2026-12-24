"use client";
import Link from "next/link";
import { memoryText, observe } from "@/domain/patterns";
import { preferencesOf, useApp } from "@/state/app-store";

export function MemorySection() {
  const { snapshot, acceptPattern, editMemory, forget, setDetectPatterns } = useApp();
  const { detectPatterns } = preferencesOf(snapshot);
  const known = Object.values(snapshot.memories).filter((memory) => memory.status === "accepted");
  const noticed = detectPatterns ? observe(snapshot) : [];
  return (
    <section id="memoria"><h2>Lo que recuerdo de ti</h2>
      <p>Solo lo que me dices y lo que se repite en tus avances. Nunca guardo cómo te sientes ni datos de salud como parte de esta memoria.</p>
      {known.length + noticed.length === 0 && <p className="muted">Todavía nada. Hacen falta al menos cinco avances reales para notar un patrón. Los ejemplos no cuentan.</p>}
      <ul className="rows">
        {known.map((memory) => { const { text, use } = memoryText(memory.id, memory.value); return (
          <li key={memory.id}><span>{text}<small>{memory.source === "said" ? "Me lo dijiste tú." : "Lo noté y lo aceptaste."} {use}</small></span>
            <span className="row-tools">{memory.id === "daypart" && <label className="select"><span className="sr-only">Momento del día</span><select value={String(memory.value)} onChange={(event) => editMemory(memory.id, event.target.value)}><option value="morning">Mañana</option><option value="afternoon">Tarde</option><option value="evening">Noche</option></select></label>}
              {memory.id.startsWith("duration:") && <input key={memory.value} type="number" min={1} max={480} aria-label="Minutos" defaultValue={Number(memory.value)} onBlur={(event) => { const value = Math.round(Number(event.target.value)); if (value >= 1 && value <= 480 && value !== memory.value) editMemory(memory.id, value); }} />}
              <button type="button" className="button" onClick={() => forget(memory.id)}>Olvidar</button></span></li>); })}
        {noticed.map((pattern) => { const { text, use } = memoryText(pattern.key, pattern.value); return (
          <li key={pattern.key}><span>{text}<small>Lo he notado en {pattern.events} avances. {pattern.active ? use : "Todavía no lo uso. ¿Lo tengo en cuenta siempre?"}</small></span>
            <span className="row-tools">{!pattern.active && <button type="button" className="button" onClick={() => acceptPattern(pattern)}>Sí</button>}<button type="button" className="button" onClick={() => forget(pattern.key)}>{pattern.active ? "No lo uses" : "No"}</button></span></li>); })}
      </ul>
      <label className="check"><input type="checkbox" checked={detectPatterns} onChange={(event) => setDetectPatterns(event.target.checked)} /> Fijarse en patrones de mis avances</label>
      <p className="muted">Las observaciones que has guardado o descartado están en <Link href="/analisis?vista=observaciones">Análisis</Link>.</p>
    </section>
  );
}
