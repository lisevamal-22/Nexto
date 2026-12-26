"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { artOf } from "./Axolotl";
import { Field } from "./settings/Account";
import { handleOf } from "@/domain/handle";
import { hrefOf } from "@/domain/settings";
import { hasExamples, useApp } from "@/state/app-store";

type View = "entrar" | "crear" | "recuperar";
const TITLES: Record<View, string> = { entrar: "Entrar en Nexto", crear: "Crear una cuenta", recuperar: "Recuperar la contraseña" };
/** `inPlace`: it stands before the page they asked for, which opens afterwards. */
export function AccountDoor({ inPlace = false }: { inPlace?: boolean }) { return <Suspense><Enter inPlace={inPlace} /></Suspense>; }

function Enter({ inPlace }: { inPlace: boolean }) {
  const { account, enterAccount, leaveAccount, notify, snapshot } = useApp(), router = useRouter(), asked = useSearchParams().get("ver"), view: View = asked === "crear" || asked === "recuperar" ? asked : "entrar";
  const [email, setEmail] = useState(""), [handle, setHandle] = useState(""), [keep, setKeep] = useState(false), [other, setOther] = useState(false), [password, setPassword] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  useEffect(() => { setProblem(""); setSent(false); setPassword(""); }, [view]);
  if (account.status === "off") return <div className="page settings"><h1>Aquí no hay cuentas</h1><p>Todo se guarda en este navegador. Para llevártelo a otro, descarga una copia en <Link href={hrefOf("copia")}>Privacidad y datos</Link>.</p></div>;
  if (account.status === "on" && account.sync !== "signin") return <div className="page settings"><h1>Ya has entrado</h1><p>{account.handle ? `@${account.handle}` : account.email}</p><div className="choices"><Link className="button primary" href="/">Ir a Inicio</Link><Link className="button" href={hrefOf("cuenta")}>Ver mi cuenta</Link></div></div>;
  const own = !hasExamples(snapshot) && Object.keys(snapshot.tasks).length + Object.keys(snapshot.habits).length + Object.keys(snapshot.notes).length > 0;
  return (
    <div className="page settings account-page account-door"><img src={artOf("cara")} alt="" width={64} height={64} /><h1>{TITLES[view]}</h1>
      {account.sync === "signin" && account.status === "on" && <p>{account.email || account.handle ? "La sesión ha caducado." : "Hay que entrar otra vez."} Lo que tenías aquí sigue guardado.</p>}
      {view === "crear" && <p>Lo tuyo se guarda en tu cuenta. Las demás personas no lo ven, y lo tienes en el móvil y en el ordenador.</p>}
      {sent ? <div className="setting" role="status"><p><strong>Mira tu correo.</strong> {view === "crear" ? "Si esa dirección aún no tenía cuenta, te he enviado un enlace para confirmarla." : "Si esa dirección tiene cuenta, te he enviado un enlace para poner una contraseña nueva."}</p><p className="hint">Puede tardar un minuto. Si no llega, mira en el correo no deseado.</p></div>
        : <form className="account-form" onSubmit={async (event) => {
          event.preventDefault(); setBusy(true);
          const reply = await enterAccount(view === "recuperar" ? { do: "forgot", email } : view === "crear" ? { do: "create", email, password, handle: handleOf(handle), keep } : { do: "enter", who: email, password, keep });
          setBusy(false);
          if (reply.problem) { setOther(!!reply.other); return setProblem(reply.problem); }
          if (reply.sent) return setSent(true);
          notify(view === "crear" ? "Cuenta creada. Ya estás dentro." : "Dentro. Tus datos ya están al día."); if (!inPlace) router.push("/");
        }}>
          {view === "entrar" ? <Field id="correo" label="Tu usuario o tu correo" type="text" auto="username" value={email} onChange={(value) => { setEmail(value); setProblem(""); }} />
            : <Field id="correo" label="Tu correo" type="email" auto="email" value={email} onChange={(value) => { setEmail(value); setProblem(""); }} />}
          {view === "crear" && <Field id="usuario" label="Tu nombre de usuario" type="text" auto="off" before="@" value={handle} hint="En minúscula. Letras sin acentos, números, puntos o guiones bajos." onChange={(value) => { setHandle(handleOf(value)); setProblem(""); }} />}
          {view !== "recuperar" && <Field id="clave" label="Tu contraseña" type="password" auto={view === "crear" ? "new-password" : "current-password"} value={password} hint={view === "crear" ? "Diez caracteres o más. Tres o cuatro palabras sueltas van bien." : undefined} onChange={(value) => { setPassword(value); setProblem(""); }} />}
          {view !== "recuperar" && <div><label className="check"><input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} /> Dejar la sesión iniciada</label><p className="hint">{keep ? "La próxima vez entras directamente. No lo marques si el aparato no es tuyo." : "Al cerrar el navegador habrá que entrar otra vez. Lo tuyo sigue en tu cuenta."}</p></div>}
          {problem && <div role="alert"><p className="composer-error">{problem}</p>{other && <div className="choices"><button type="button" className="button danger" onClick={() => void leaveAccount()}>Quitar los datos de la otra persona</button></div>}{other && account.waiting > 0 && <p className="hint">Tiene cambios que aún no están en su cuenta. Si los quitas, se pierden.</p>}</div>}
          <button type="submit" className="button primary" disabled={busy}>{busy ? "Un momento…" : { entrar: "Entrar", crear: "Crear la cuenta", recuperar: "Enviarme un enlace" }[view]}</button>
          {view !== "recuperar" && own && account.status === "out" && <p className="hint">Lo que ya tienes en este navegador se sumará a tu cuenta. No se borra nada.</p>}
          {view === "crear" && <p className="hint">Antes de crearla, mira <Link href="/privacidad">qué se guarda y quién podría verlo</Link>.</p>}
        </form>}
      <p className="account-other">{view !== "entrar" && <Link href="/cuenta">Ya tengo cuenta</Link>}{view === "entrar" && <><span>¿Es tu primera vez? <Link href="/cuenta?ver=crear">Crear una cuenta</Link></span><Link href="/cuenta?ver=recuperar">No recuerdo la contraseña</Link></>}</p>
    </div>
  );
}
