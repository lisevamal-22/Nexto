"use client";
import { useEffect, useState } from "react";
import { REPORT_KINDS, type ReportKind } from "@/data/account";
import { dropComment, keepComment, readComments, type Comment } from "@/data/comments";
import { readErrors } from "@/data/errors";
import { keepUsage, readUsage, resetUsage, totalsOf, type Totals } from "@/data/usage";
import { correctionsIn, type Corrections } from "@/domain/corrections";
import { addDays, dayOf, mondayOf, momentText } from "@/domain/dates";
import type { Snapshot } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { saveFile } from "../save-file";
import { Setting } from "./parts";

const NAMES: Record<ReportKind, string> = { fallo: "Algo no funciona", lio: "No lo entiendo", ia: "El asistente se ha equivocado", falta: "Echo algo en falta", lento: "Va lento", aspecto: "Se ve mal", idea: "Una idea", bien: "Esto me ayuda" };
const PLACES: [string, string][] = [["", "En general"], ["inicio", "Inicio"], ["desbloquear", "Desbloquear"], ["tareas", "Tareas y proyectos"], ["calendario", "Calendario"], ["habitos", "Hábitos y rutinas"], ["analisis", "Análisis"], ["ajolote", "Ajolote"], ["rescate", "Modo rescate"], ["avisos", "Avisos"], ["configuracion", "Configuración"]];
const VERSION = process.env.APP_VERSION ?? "";
const WEEKS_AGO = 11;
const since = () => new Date(`${addDays(mondayOf(dayOf(new Date())), -7 * WEEKS_AGO)}T00:00:00`).toISOString();

const times = (count: number) => (count === 1 ? "una vez" : `${count} veces`);
const FIELD = { type: "qué era", category: "el área", date: "la fecha", removed: "la quitaste" };
/** The count in sentences. What has not happened is not mentioned. */
export function usageLines(total: Totals, corrections: Corrections): [string, string][] {
  const { started = 0, another = 0, smaller = 0, rescue = 0, listSaved = 0, listLeft = 0, undone = 0, aiOk = 0, aiFailed = 0 } = total;
  const lines: [string, string][] = [];
  if (started + another + smaller) lines.push(["Siguiente paso", [started && `lo empezaste ${times(started)}`, another && `pediste otro ${times(another)}`, smaller && `lo pediste más pequeño ${times(smaller)}`].filter(Boolean).join(", ")]);
  if (corrections.understood) lines.push(["Lo que entendí de lo que contaste", corrections.changed ? `de ${corrections.understood} cosas cambiaste ${corrections.changed}: ${(Object.keys(FIELD) as (keyof typeof FIELD)[]).filter((what) => corrections.by[what]).map((what) => `${FIELD[what]}, ${corrections.by[what]}`).join("; ")}` : `${corrections.understood === 1 ? "una cosa" : `${corrections.understood} cosas`}, sin cambiar nada`]);
  if (listSaved + listLeft) lines.push(["Listas para revisar", [listSaved && `guardaste ${listSaved}`, listLeft && `descartaste ${listLeft}`].filter(Boolean).join(", ")]);
  if (undone) lines.push(["Cambios del asistente", `deshiciste ${undone}`]);
  if (aiOk + aiFailed) lines.push(["La IA", aiFailed ? `no contestó ${aiFailed} de ${aiOk + aiFailed} veces` : `contestó siempre, ${times(aiOk)}`]);
  if (rescue) lines.push(["Modo rescate", `lo abriste ${times(rescue)}`]);
  return lines.map(([name, text]) => [name, `${text.charAt(0).toUpperCase()}${text.slice(1)}.`]);
}
const linesNow = (snapshot: Snapshot) => usageLines(totalsOf(readUsage()), correctionsIn(snapshot, since()));

/** Is the app useful? It counts what the app got right or wrong, never how long someone stays or how often they come. */
export function UsageSetting() {
  const snapshot = useApp((state) => state.snapshot), [seen, setSeen] = useState<{ on: boolean; lines: [string, string][] } | null>(null);
  const look = () => setSeen({ on: !readUsage().off, lines: linesNow(snapshot) });
  useEffect(look, [snapshot]);
  if (!seen) return <Setting id="uso">{null}</Setting>;
  return <Setting id="uso">
    <label className="check"><input type="checkbox" checked={seen.on} onChange={(event) => { keepUsage(event.target.checked); look(); }} /> <span>Llevar esta cuenta</span></label>
    {!seen.on ? <p className="muted">No se cuenta nada. Lo que había se ha borrado.</p> : seen.lines.length ? <><dl className="gets">{seen.lines.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl><button type="button" className="button" onClick={() => { resetUsage(); look(); }}>Empezar la cuenta de cero</button></> : <p className="muted">Todavía no hay nada que contar.</p>}
    <p className="hint">Son las últimas doce semanas. No mide cuánto tiempo pasas aquí ni cuántos días entras: usar poco Nexto también puede ser buena señal. Lo que corriges sale de tu conversación y se va si la borras.</p></Setting>;
}

/** Says what happens to whoever keeps this running. Without an account it is kept here, and the user takes it wherever they want. */
export function ReportSetting() {
  const { account, report, notify, snapshot } = useApp();
  const [kind, setKind] = useState<ReportKind>("fallo"), [place, setPlace] = useState(""), [text, setText] = useState(""), [technical, setTechnical] = useState(true), [usage, setUsage] = useState(false), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false), [kept, setKept] = useState<Comment[]>([]);
  const sends = account.status === "on";
  // A link can say what it is about, so it does not have to be chosen again.
  useEffect(() => {
    const asked = new URLSearchParams(location.search), what = asked.get("que"), where = asked.get("de");
    if (REPORT_KINDS.some((name) => name === what)) setKind(what as ReportKind);
    if (PLACES.some(([value]) => value === where)) setPlace(where!);
    setKept(readComments());
  }, []);
  const details = (): Record<string, string> => ({
    ...(place ? { apartado: place } : {}), ...(VERSION ? { version: VERSION } : {}),
    ...(technical ? { pantalla: `${innerWidth}×${innerHeight}`, navegador: navigator.userAgent.slice(0, 200), ...Object.fromEntries(readErrors().slice(0, 5).map((item, index) => [`fallo ${index + 1}`, `${item.what} en ${item.where} ${item.at_line ?? ""}`.trim()])) } : {}),
    ...(usage ? Object.fromEntries(linesNow(snapshot).map(([name, line]) => [`uso, ${name.toLowerCase()}`.slice(0, 40), line.slice(0, 300)])) : {}),
  });
  async function send() {
    setBusy(true);
    const wrong = sends ? await report(kind, text.trim(), details()) : keepComment({ id: crypto.randomUUID(), at: new Date().toISOString(), kind: NAMES[kind], text: text.trim(), details: details() }) ? null : "No cabe otro. Descarga los que hay y quita alguno.";
    setBusy(false);
    if (wrong) return setProblem(wrong);
    setText(""); setKept(readComments()); notify(sends ? "Enviado. Gracias por contarlo." : "Guardado en este navegador.");
  }
  return <Setting id="contar">
    {!sends && <p>{account.status === "off" ? "Esta instalación es tuya, así que no hay a quién enviarlo: se guarda en este navegador." : "Sin entrar en tu cuenta no se envía: se guarda en este navegador."} Puedes descargarlo y dárselo a quien te ayude.</p>}
    <form className="account-form" onSubmit={(event) => { event.preventDefault(); void send(); }}>
      <fieldset className="options"><legend className="sr-only">Qué pasa</legend>{REPORT_KINDS.map((value) => <label key={value}><input type="radio" name="contar" checked={kind === value} onChange={() => setKind(value)} /><span><strong>{NAMES[value]}</strong></span></label>)}</fieldset>
      <div className="account-field field"><label htmlFor="contar-texto">Cuéntalo con tus palabras</label><textarea id="contar-texto" rows={4} required maxLength={2000} value={text} onChange={(event) => { setText(event.target.value); setProblem(""); }} /></div>
      <label className="select">Dónde pasa <select value={place} onChange={(event) => setPlace(event.target.value)}>{PLACES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
      <label className="check"><input type="checkbox" checked={technical} onChange={(event) => setTechnical(event.target.checked)} /> <span>Incluir también el tamaño de la pantalla, el navegador y los últimos fallos técnicos</span></label>
      <label className="check"><input type="checkbox" checked={usage} onChange={(event) => setUsage(event.target.checked)} /> <span>Incluir «Cómo te está sirviendo», que son solo números</span></label>
      {problem && <p className="composer-error" role="alert">{problem}</p>}
      <button type="submit" className="button" disabled={busy || !text.trim()}>{sends ? (busy ? "Enviando…" : "Enviar") : "Guardar"}</button><p className="hint">No va nada de tus tareas ni de tus hábitos, salvo lo que escribas aquí. Siempre va la versión de Nexto{VERSION && `, ${VERSION}`}.</p></form>
    {kept.length > 0 && <><h3>Guardados aquí</h3><ul className="rows">{kept.map((item) => <li key={item.id}><span>{item.text}<small>{item.kind}. {momentText(new Date(item.at))}</small></span><button type="button" className="button" aria-label={`Borrar el comentario «${item.text.slice(0, 40)}»`} onClick={() => { dropComment(item.id); setKept(readComments()); }}>Borrar</button></li>)}</ul><button type="button" className="button" onClick={() => saveFile(JSON.stringify(kept, null, 1), `nexto-comentarios-${dayOf(new Date())}.json`, "application/json")}>Descargarlos</button></>}
  </Setting>;
}
