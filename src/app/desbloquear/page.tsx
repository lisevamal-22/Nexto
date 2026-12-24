"use client";
import { Phone } from "lucide-react";
import Link from "next/link";
import { Composer } from "@/components/Composer";
import { ItemCard } from "@/components/ItemCard";
import { canUndo } from "@/domain/changes";
import type { ItemType } from "@/domain/types";
import { findItem, useApp, type Item } from "@/state/app-store";

const GROUPS: [ItemType, string][] = [["task", "Para hacer"], ["project", "Proyectos posibles"], ["intention", "Ganas, sin compromiso"], ["concern", "Lo que te pesa"], ["info", "Para recordar"]];

export default function Unload() {
  const { snapshot, log, mode, thinking, undo } = useApp();
  const messages = Object.values(snapshot.messages).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const reply = messages.findLast((message) => message.role === "assistant");
  const said = reply && messages[messages.indexOf(reply) - 1];
  const items = (reply?.itemIds ?? []).map((id) => findItem(snapshot, id)).filter((item): item is Item => !!item);
  const entry = log.find((item) => item.id === reply?.changeId);
  const earlier = messages.filter((message) => message !== reply && message !== said);
  return (
    <div className="page unload">
      <header><h1>Desbloquear</h1><p>{mode === "demo" ? <><span className="tag">Asistente en modo demo</span> Ordena con reglas sencillas, sin IA. Puede equivocarse más.</> : "Lo que escribas se envía a la IA para ordenarlo."}</p></header>
      <Composer variant="sheet" />
      <div aria-live="polite">{thinking && <p className="thinking">Leyendo con calma…</p>}</div>
      {reply && !thinking && <section className="answer" aria-label="Respuesta" key={reply.id}>
        {said && <blockquote>{said.text}</blockquote>}
        <p className="reply">{reply.text}</p>
        {reply.source === "safety" && <div className="help">
          <a className="button primary large" href="tel:024"><Phone size={20} aria-hidden /> Llamar al 024</a><p>Atención a la conducta suicida. Gratis, confidencial y a cualquier hora.</p>
          <a className="button large" href="tel:112"><Phone size={20} aria-hidden /> Llamar al 112</a><p>Si hay peligro ahora mismo, para ti o para otra persona.</p>
          <p>Si puedes, avisa también a alguien de confianza para que esté contigo.</p></div>}
        {GROUPS.map(([type, title]) => { const group = items.filter((item) => item.type === type); return group.length > 0 && <div className="group" key={type}><h2>{title}</h2><ul>{group.map((item) => <ItemCard key={item.record.id} item={item} />)}</ul></div>; })}
        {items.length > 0 && <div className="answer-actions"><Link className="button primary" href="/">Ver mi siguiente paso</Link>{entry && canUndo(snapshot, entry) && <button type="button" className="button quiet" onClick={() => undo(entry.id)}>Deshacer todo</button>}</div>}
        {entry?.undone && <p className="muted">Deshecho. Tu texto sigue aquí arriba por si quieres recuperarlo.</p>}
      </section>}
      {earlier.length > 0 && <details className="earlier"><summary>Conversaciones anteriores</summary><ol>{earlier.map((message) => <li key={message.id} className={message.role}><span className="sr-only">{message.role === "user" ? "Tú: " : "Asistente: "}</span>{message.text}</li>)}</ol></details>}
    </div>
  );
}
