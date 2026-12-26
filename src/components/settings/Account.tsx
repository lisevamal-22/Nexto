"use client";
import Link from "next/link";
import { useState } from "react";
import { momentText } from "@/domain/dates";
import { SYNC_WORDS } from "@/state/account";
import { useApp } from "@/state/app-store";
import { Setting } from "./parts";

/** Where the data lives, in one place: only here, or here and in an account. */
export function AccountSetting() {
  const { account, syncNow, leaveAccount } = useApp(), [asking, setAsking] = useState<"" | "leave" | "delete" | "password">("");
  if (account.status === "off") return <Setting id="cuenta"><p>Aquí no hay cuentas ni servidor que guarde nada. Todo se queda en este navegador, y cualquiera que lo use con tu sesión abierta puede verlo, porque Nexto no tiene contraseña.</p></Setting>;
  if (account.status === "out") return <Setting id="cuenta"><Trial /><p>No has entrado en ninguna.</p><div className="choices"><Link className="button primary" href="/cuenta">Entrar</Link><Link className="button" href="/cuenta?ver=crear">Crear una cuenta</Link></div><p className="hint"><Link href="/privacidad">Qué se guarda y quién podría verlo</Link></p></Setting>;
  const trouble = account.sync !== "ok" && account.sync !== "busy" ? SYNC_WORDS[account.sync] : null;
  return <Setting id="cuenta"><Trial /><p>{account.email ? <>Has entrado como <strong>{account.handle ? `@${account.handle}` : account.email}</strong>{account.handle && `, con ${account.email}`}.</> : "Este navegador está unido a tu cuenta."} Lo que haces se guarda aquí y también en tu cuenta.</p>
    <p role="status">{trouble ?? (account.sync === "busy" ? "Poniéndome al día…" : account.at ? `Al día. La última vez, ${momentText(new Date(account.at)).toLowerCase()}.` : "Al día.")}{account.waiting > 0 && ` ${account.waiting === 1 ? "Queda un cambio" : `Quedan ${account.waiting} cambios`} por enviar.`}</p>
    <div className="choices">{account.sync === "signin" ? <Link className="button primary" href="/cuenta">Entrar otra vez</Link> : <button type="button" className="button" disabled={account.sync === "busy"} onClick={() => void syncNow()}>Ponerlo al día ahora</button>}<button type="button" className="button" aria-expanded={asking === "leave"} onClick={() => setAsking(asking === "leave" ? "" : "leave")}>Salir de la cuenta</button></div>
    {asking === "leave" && <div className="item-ask"><p>{account.waiting > 0 ? <strong>Hay cambios que aún no están en tu cuenta. Si los quitas de aquí, se pierden.</strong> : "Lo tuyo se quita de este navegador y sigue en tu cuenta. Al entrar otra vez, vuelve."}</p><div className="choices"><button type="button" className="button" onClick={() => void leaveAccount()}>Salir</button><button type="button" className="button quiet" onClick={() => setAsking("")}>Cancelar</button></div></div>}
    <div className="choices"><button type="button" className="button quiet" aria-expanded={asking === "password"} onClick={() => setAsking(asking === "password" ? "" : "password")}>Cambiar la contraseña</button><button type="button" className="button quiet" aria-expanded={asking === "delete"} onClick={() => setAsking(asking === "delete" ? "" : "delete")}>Borrar la cuenta</button></div>
    {asking === "password" && <NewPassword onDone={() => setAsking("")} />}
    {asking === "delete" && <DeleteAccount onCancel={() => setAsking("")} />}
    <p className="hint"><Link href="/privacidad">Qué se guarda y quién podría verlo</Link></p>
  </Setting>;
}
function Trial() { return useApp((state) => state.account.trial) ? <p><span className="tag">Versión de prueba</span> Lo que pongas aquí se puede borrar sin avisar.</p> : null; }

export function Field({ id, label, type, value, onChange, hint, auto, before }: { id: string; label: string; type: "email" | "password" | "text"; /** Written in front, and not part of what is typed. */ before?: string; value: string; onChange: (value: string) => void; hint?: string; auto: string }) {
  const [shown, setShown] = useState(false);
  return <div className="account-field"><label htmlFor={id}>{label}</label><div className="choices">{before && <span className="field-before" aria-hidden="true">{before}</span>}<input id={id} className="text-field" type={shown ? "text" : type} autoComplete={auto} {...(type === "text" ? { autoCapitalize: "none", autoCorrect: "off", spellCheck: false } : {})} required maxLength={200} value={value} aria-describedby={hint ? `${id}-ayuda` : undefined} onChange={(event) => onChange(event.target.value)} />{type === "password" && <button type="button" className="button quiet" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? "Ocultar" : "Ver"}</button>}</div>{hint && <p className="hint" id={`${id}-ayuda`}>{hint}</p>}</div>;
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
    <p>Se borra tu cuenta y todo lo que guarda en el servidor, y también lo de este navegador. No se puede deshacer. Si quieres conservarlo, descarga antes una copia.</p>
    <Field id="clave-borrar" label="Tu contraseña" type="password" auto="current-password" value={password} onChange={(value) => { setPassword(value); setProblem(""); }} />
    {problem && <p className="composer-error" role="alert">{problem}</p>}
    <div className="choices"><button type="button" className="button primary" onClick={onCancel}>Dejarla como está</button><button type="submit" className="button danger" disabled={busy}>Borrar mi cuenta</button></div></form>;
}
