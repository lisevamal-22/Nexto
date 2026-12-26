"use client";
import { Phone } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BlockView, useChoose } from "@/components/Blocks";
import { Companion, useWriting } from "@/components/companion/Companion";
import { Composer } from "@/components/Composer";
import { ItemCard } from "@/components/ItemCard";
import { canUndo } from "@/domain/changes";
import { hrefOf } from "@/domain/settings";
import type { Message } from "@/domain/types";
import { conversationOf, findItem, useApp, type Item } from "@/state/app-store";

const RECENT = 6;

export default function Conversation() {
  const { snapshot, mode, aiCode } = useApp();
  const writing = useWriting();
  const [all, setAll] = useState(false);
  const messages = conversationOf(snapshot);
  const shown = all ? messages : messages.slice(-RECENT);
  const last = messages.at(-1);
  const seen = useRef<string | undefined>(undefined);
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    // Bring the newest reply into view, keeping what the user said just above it.
    if (last && seen.current !== last.id) end.current?.scrollIntoView({ block: "start", behavior: seen.current && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
    seen.current = last?.id;
  }, [last]);
  const editing = last?.block?.status === "open" && ["review", "steps"].includes(last.block.type);
  return (
    <div className={`page unload${messages.length ? " talking" : ""}${editing ? " editing" : ""}`}>
      <header><div className="unload-title"><h1>Desbloquear</h1><Companion place="petHome" moment={writing ? "writing" : "nothing"} /></div><p>{mode === "demo" ? <><span className="tag">Asistente en modo demo</span> Entiende frases sencillas con reglas, sin IA. Puede equivocarse más.{aiCode === "account" && <> <Link href="/cuenta">Entrar para usar la IA</Link></>}{aiCode === "missing" && <> <Link href={hrefOf("acceso")}>Escribir el código de la IA</Link></>}</> : "Con IA. Recibe lo que escribes y los títulos de las tareas relacionadas."}</p></header>
      {messages.length > shown.length && <button type="button" className="button quiet earlier" onClick={() => setAll(true)}>Ver mensajes anteriores</button>}
      {messages.length > 0 && <ol className="thread" aria-live="polite" aria-relevant="additions">{shown.map((message, index) => (
        <li key={message.id} className={message.role} ref={index === Math.max(0, shown.length - (last?.role === "assistant" && shown.at(-2)?.role === "user" ? 2 : 1)) ? end : undefined}>
          {message.role === "user" ? <p><span className="sr-only">Tú: </span>{message.text}</p> : <Reply message={message} latest={message === last} />}
        </li>))}</ol>}
      <div className={messages.length ? "dock" : undefined}><Composer variant={messages.length ? "bar" : "sheet"} label={messages.length ? "Sigue contándome" : undefined} /></div>
    </div>
  );
}

function Reply({ message, latest }: { message: Message; latest: boolean }) {
  const { snapshot, log, undo } = useApp();
  const choose = useChoose(message.id);
  const items = message.itemIds.map((id) => findItem(snapshot, id)).filter((item): item is Item => !!item);
  const entry = message.changeId ? log.find((item) => item.id === message.changeId) : undefined;
  return (
    <>
      <p className="reply"><span className="sr-only">Asistente: </span>{message.text}</p>
      {message.source === "safety" && <div className="help">
        <a className="button primary large" href="tel:024"><Phone size={20} aria-hidden /> Llamar al 024</a><p>Atención a la conducta suicida. Gratis, confidencial y a cualquier hora.</p>
        <a className="button large" href="tel:112"><Phone size={20} aria-hidden /> Llamar al 112</a><p>Si hay peligro ahora mismo, para ti o para otra persona.</p>
        <p>Si puedes, avisa también a alguien de confianza para que esté contigo.</p></div>}
      {items.length > 0 && (latest ? <ul className="saved">{items.map((item) => <ItemCard key={item.record.id} item={item} />)}</ul> : <p className="block-line">{items.length === 1 ? "Guardado un elemento." : `Guardados ${items.length} elementos.`}</p>)}
      {entry && (entry.undone ? <p className="block-line">Deshecho.</p> : canUndo(snapshot, entry) && <button type="button" className="text-button" onClick={() => undo(entry.id)}>Deshacer</button>)}
      <BlockView message={message} latest={latest} />
      {latest && (entry?.undone || message.block?.status === "dismissed") && <p className="block-line">¿No te he entendido bien? <Link href="/configuracion/datos?que=ia&de=desbloquear#contar">Contarlo</Link></p>}
      {latest && message.suggestions.length > 0 && <div className="suggestions">{message.suggestions.map((option) => <button key={option.label} type="button" className="button quiet" onClick={() => void choose(option, true)}>{option.label}</button>)}</div>}
    </>
  );
}
