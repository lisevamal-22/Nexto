"use client";
import Link from "next/link";
import { useState } from "react";
import type { ReportKind } from "@/data/account";
import { readErrors } from "@/data/errors";
import { momentText } from "@/domain/dates";
import { SYNC_WORDS } from "@/state/account";
import { useApp } from "@/state/app-store";
import { Setting } from "./parts";

/** Where the data lives, in one place: only here, or here and in an account. */
export function AccountSetting() {
  const { account, syncNow, leaveAccount } = useApp(), [asking, setAsking] = useState<"" | "leave" | "delete" | "password">("");
  if (account.status === "off") return <Setting id="cuenta"><p>Aquí no hay cuentas ni servidor que guarde nada. Todo se queda en este navegador, y cualquiera que lo use con tu sesión abierta puede verlo, porque Nexto no tiene contraseña.</p></Setting>;
  if (account.status === "out") return <Setting id="cuenta"><Trial /><p>No has entrado en ninguna. Todo se queda en este navegador, y así funciona entero.</p><p>Con una cuenta, lo tuyo se guarda también en un servidor: lo tienes en el móvil y en el ordenador, y no se pierde si este navegador lo borra.</p><div className="choices"><Link className="button primary" href="/cuenta">Entrar</Link><Link className="button" href="/cuenta?ver=crear">Crear una cuenta</Link></div><p className="hint"><Link href="/privacidad">Qué se guarda y quién podría verlo</Link></p></Setting>;
  const trouble = account.sync !== "ok" && account.sync !== "busy" ? SYNC_WORDS[account.sync] : null;
  return <Setting id="cuenta"><Trial /><p>{account.email ? <>Has entrado como <strong>{account.email}</strong>.</> : "Este navegador está unido a tu cuenta."} Lo que haces se guarda aquí y también en tu cuenta.</p>
    <p role="status">{trouble ?? (account.sync === "busy" ? "Poniéndome al día…" : account.at ? `Al día. La última vez, ${momentText(new Date(account.at)).toLowerCase()}.` : "Al día.")}{account.waiting > 0 && ` ${account.waiting === 1 ? "Queda un cambio" : `Quedan ${account.waiting} cambios`} por enviar.`}</p>
    <div className="choices">{account.sync === "signin" ? <Link className="button primary" href="/cuenta">Entrar otra vez</Link> : <button type="button" className="button" disabled={account.sync === "busy"} onClick={() => void syncNow()}>Ponerlo al día ahora</button>}<button type="button" className="button" aria-expanded={asking === "leave"} onClick={() => setAsking(asking === "leave" ? "" : "leave")}>Salir de la cuenta</button></div>
    {asking === "leave" && <div className="item-ask"><p>{account.waiting > 0 ? <strong>Hay cambios que aún no están en tu cuenta. Si los quitas de aquí, se pierden.</strong> : "¿Qué hago con lo que hay en este navegador? En tu cuenta sigue todo."}</p><div className="choices"><button type="button" className="button" onClick={() => void leaveAccount(false)}>Salir y dejarlo aquí</button><button type="button" className="button" onClick={() => void leaveAccount(true)}>Salir y quitarlo de aquí</button><button type="button" className="button quiet" onClick={() => setAsking("")}>Cancelar</button></div><p className="hint">Si el ordenador no es tuyo, quítalo.</p></div>}
    <div className="choices"><button type="button" className="button quiet" aria-expanded={asking === "password"} onClick={() => setAsking(asking === "password" ? "" : "password")}>Cambiar la contraseña</button><button type="button" className="button quiet" aria-expanded={asking === "delete"} onClick={() => setAsking(asking === "delete" ? "" : "delete")}>Borrar la cuenta</button></div>
    {asking === "password" && <NewPassword onDone={() => setAsking("")} />}
    {asking === "delete" && <DeleteAccount onCancel={() => setAsking("")} />}
    <p className="hint"><Link href="/privacidad">Qué se guarda y quién podría verlo</Link></p>
  </Setting>;
}
function Trial() { return useApp((state) => state.account.trial) ? <p><span className="tag">Versión de prueba</span> Lo que pongas aquí se puede borrar sin avisar.</p> : null; }

export function Field({ id, label, type, value, onChange, hint, auto }: { id: string; label: string; type: "email" | "password"; value: string; onChange: (value: string) => void; hint?: string; auto: string }) {
  const [shown, setShown] = useState(false);
  return <div className="account-field"><label htmlFor={id}>{label}</label><div className="choices"><input id={id} className="text-field" type={shown ? "text" : type} autoComplete={auto} required maxLength={200} value={value} aria-describedby={hint ? `${id}-ayuda` : undefined} onChange={(event) => onChange(event.target.value)} />{type === "password" && <button type="button" className="button quiet" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? "Ocultar" : "Ver"}</button>}</div>{hint && <p className="hint" id={`${id}-ayuda`}>{hint}</p>}</div>;
}
/** `byLink`: they come from an e-mail, so the old one is not asked for. */
export function NewPassword({ byLink = false, onDone }: { byLink?: boolean; onDone: () => void }) {
  const { changePassword, notify } = useApp(), [old, setOld] = useState(""), [next, setNext] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false);
  return <form className="account-form" onSubmit={async (event) => { event.preventDefault(); setBusy(true); const wrong = await changePassword(next, byLink ? undefined : old); setBusy(false); if (wrong) return setProblem(wrong); notify("Contraseña cambiada. En los demás aparatos habrá que entrar otra vez."); onDone(); }}>
    {!byLink && <Field id="clave-antigua" label="La de ahora" type="password" auto="current-password" value={old} onChange={(value) => { setOld(value); setProblem(""); }} />}
    <Field id="clave-nueva" label="La nueva" type="password" auto="new-password" value={next} hint="Diez caracteres o más. Tres o cuatro palabras sueltas van bien." onChange={(value) => { setNext(value); setProblem(""); }} />
    {problem && <p className="composer-error" role="alert">{problem}</p>}
    <button type="submit" className="button primary" disabled={busy}>{busy ? "Un momento…" : "Guardar la contraseña"}</button></form>;
}
function DeleteAccount({ onCancel }: { onCancel: () => void }) {
  const deleteAccount = useApp((state) => state.deleteAccount), [password, setPassword] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false);
  return <form className="account-form item-ask" onSubmit={async (event) => { event.preventDefault(); setBusy(true); const wrong = await deleteAccount(password); setBusy(false); if (wrong) setProblem(wrong); }}>
    <p>Se borra tu cuenta y todo lo que guarda en el servidor, y no se puede deshacer. Lo que hay en este navegador se queda.</p>
    <Field id="clave-borrar" label="Tu contraseña" type="password" auto="current-password" value={password} onChange={(value) => { setPassword(value); setProblem(""); }} />
    {problem && <p className="composer-error" role="alert">{problem}</p>}
    <div className="choices"><button type="button" className="button primary" onClick={onCancel}>Dejarla como está</button><button type="submit" className="button danger" disabled={busy}>Borrar mi cuenta</button></div></form>;
}

const KINDS: [ReportKind, string][] = [["fallo", "Algo no funciona"], ["lio", "No lo entiendo"], ["falta", "Echo algo en falta"], ["lento", "Va lento"], ["aspecto", "Se ve mal"], ["idea", "Una idea"]];
/** Says what happens to whoever keeps this running. It takes one box, and shows what goes with it. */
export function ReportSetting() {
  const { account, report, notify } = useApp(), [kind, setKind] = useState<ReportKind>("fallo"), [text, setText] = useState(""), [technical, setTechnical] = useState(true), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false);
  if (account.status !== "on") return <Setting id="contar"><p>{account.status === "off" ? "Aquí no hay a quién enviarlo: esta instalación es tuya. Los últimos fallos están más abajo, por si los necesitas." : "Para enviarlo hace falta haber entrado en tu cuenta."}</p></Setting>;
  const details = (): Record<string, string> => ({ pantalla: `${innerWidth}×${innerHeight}`, navegador: navigator.userAgent.slice(0, 200), ...Object.fromEntries(readErrors().slice(0, 5).map((item, index) => [`fallo ${index + 1}`, `${item.what} en ${item.where} ${item.at_line ?? ""}`.trim()])) });
  return <Setting id="contar"><form className="account-form" onSubmit={async (event) => { event.preventDefault(); setBusy(true); const wrong = await report(kind, text.trim(), technical ? details() : {}); setBusy(false); if (wrong) return setProblem(wrong); setText(""); notify("Enviado. Gracias por contarlo."); }}>
    <fieldset className="options"><legend className="sr-only">Qué pasa</legend>{KINDS.map(([value, name]) => <label key={value}><input type="radio" name="contar" checked={kind === value} onChange={() => setKind(value)} /><span><strong>{name}</strong></span></label>)}</fieldset>
    <div className="account-field field"><label htmlFor="contar-texto">Cuéntalo con tus palabras</label><textarea id="contar-texto" rows={4} required maxLength={2000} value={text} onChange={(event) => { setText(event.target.value); setProblem(""); }} /></div>
    <label className="check"><input type="checkbox" checked={technical} onChange={(event) => setTechnical(event.target.checked)} /> <span>Enviar también el tamaño de la pantalla, el navegador y los últimos fallos técnicos</span></label>
    {problem && <p className="composer-error" role="alert">{problem}</p>}
    <button type="submit" className="button" disabled={busy || !text.trim()}>{busy ? "Enviando…" : "Enviar"}</button><p className="hint">No va nada de tus tareas ni de tus hábitos.</p></form></Setting>;
}
