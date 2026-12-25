"use client";
import { ArrowUp, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAX_TEXT } from "@/ai/contract";
import { useApp } from "@/state/app-store";

const DRAFT = "nexto-borrador";
interface Recognition extends EventTarget {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
}

export function Composer({ variant, label = "Vale, cuéntame. ¿Qué tenemos hoy entre manos?", onDone }: { variant: "bar" | "sheet"; label?: string; onDone?: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [canGoOffline, setCanGoOffline] = useState(false);
  const [canDictate, setCanDictate] = useState(false);
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const thinking = useApp((state) => state.thinking);
  const unload = useApp((state) => state.send);
  const cancel = useApp((state) => state.cancel);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setCanDictate("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
    return () => recognition.current?.abort();
  }, []);
  // What is being written survives reloading or going to another page, in this tab only.
  useEffect(() => { try { setText((now) => now || (sessionStorage.getItem(DRAFT) ?? "")); } catch { /* Without it, it just is not kept. */ } }, []);
  function write(next: string) { setText(next); try { if (next) sessionStorage.setItem(DRAFT, next); else sessionStorage.removeItem(DRAFT); } catch { /* The same. */ } }
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, variant === "bar" ? 160 : 420)}px`;
  }, [text, variant]);

  async function send(offline = false) {
    if (thinking) return;
    recognition.current?.stop();
    setError(""); setCanGoOffline(false); setSending(true);
    const result = await unload(text, offline);
    setSending(false);
    if (result.ok) { write(""); onDone?.(); }
    else { setError(result.message); setCanGoOffline(!!result.canGoOffline); }
    // On touch screens the keyboard would cover the reply.
    if (result.ok && matchMedia("(pointer: coarse)").matches) area.current?.blur(); else area.current?.focus();
  }
  function dictate() {
    if (listening) return recognition.current?.stop();
    const scope = window as unknown as Record<string, (new () => Recognition) | undefined>;
    const Api = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
    if (!Api) return;
    const session = new Api();
    session.lang = "es-ES"; session.continuous = true; session.interimResults = false;
    session.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const said = event.results[i]![0]!.transcript.trim();
        // Each pause becomes a line, which also helps to tell ideas apart.
        if (event.results[i]!.isFinal && said) { const current = area.current?.value ?? ""; write(current.trim() ? `${current.trimEnd()}\n${said}` : said); }
      }
    };
    session.onend = () => setListening(false);
    session.onerror = (event) => { if (event.error !== "no-speech" && event.error !== "aborted") setError(event.error === "not-allowed" ? "El navegador no me deja usar el micrófono. Puedes escribirlo." : "El dictado se ha cortado. Lo que ya estaba escrito sigue aquí."); };
    recognition.current = session;
    setError("");
    try { session.start(); setListening(true); } catch { setError("No he podido activar el dictado. Puedes escribirlo."); }
  }
  const id = `soltar-${variant}`;
  return (
    <form className={`composer composer-${variant}`} onSubmit={(event) => { event.preventDefault(); void send(); }}>
      <label htmlFor={id}>{label}</label>
      <div className="composer-row">
        <textarea id={id} ref={area} rows={variant === "bar" ? 1 : 5} maxLength={MAX_TEXT} value={text} disabled={thinking} aria-describedby={error ? `${id}-error` : undefined}
          placeholder={variant === "bar" ? "Suéltalo todo, sin ordenar" : "Escríbelo como te salga. Tareas, preocupaciones, ideas sueltas…"}
          onChange={(event) => { write(event.target.value); if (error) setError(""); }}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing && (event.metaKey || event.ctrlKey || (variant === "bar" && !event.shiftKey))) { event.preventDefault(); void send(); } }} />
        <div className="composer-actions">
          {canDictate && <button type="button" className="button quiet icon-only" aria-pressed={listening} aria-label={listening ? "Parar dictado" : "Dictar"} onClick={dictate}>{listening ? <Square size={18} aria-hidden /> : <Mic size={20} aria-hidden />}</button>}
          {variant === "bar" ? <button type="submit" className="button primary icon-only" aria-label="Ordenar" disabled={thinking}><ArrowUp size={20} aria-hidden /></button>
            : <button type="submit" className="button primary" disabled={thinking}>{thinking ? "Ordenando…" : "Ordenar"}</button>}
        </div>
      </div>
      {sending && thinking && <p className="processing" role="status"><span className="pulse" aria-hidden="true" />Leyendo lo que has escrito… <button type="button" className="text-button" onClick={cancel}>Cancelar</button></p>}
      {listening && <p className="hint" role="status">Te escucho. Tu navegador puede enviar el audio a su propio servicio para transcribirlo.</p>}
      {error && <p className="composer-error" id={`${id}-error`} role="alert">{error}{canGoOffline && <> <button type="button" className="text-button" onClick={() => void send()}>Reintentar</button> <button type="button" className="text-button" onClick={() => void send(true)}>Ordenar sin IA</button></>}</p>}
    </form>
  );
}
