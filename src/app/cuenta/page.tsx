"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Field } from "@/components/settings/Account";
import { hrefOf } from "@/domain/settings";
import { hasExamples, useApp } from "@/state/app-store";

type View = "entrar" | "crear" | "recuperar";
const TITLES: Record<View, string> = { entrar: "Entrar", crear: "Crear una cuenta", recuperar: "Recuperar la contraseña" };
export default function AccountPage() { return <Suspense><Enter /></Suspense>; }

function Enter() {
  const { account, enterAccount, notify, snapshot } = useApp(), router = useRouter(), asked = useSearchParams().get("ver"), view: View = asked === "crear" || asked === "recuperar" ? asked : "entrar";
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  useEffect(() => { setProblem(""); setSent(false); setPassword(""); }, [view]);
  if (account.status === "off") return <div className="page settings"><h1>Aquí no hay cuentas</h1><p>Todo se guarda en este navegador. Para llevártelo a otro, descarga una copia en <Link href={hrefOf("copia")}>Privacidad y datos</Link>.</p></div>;
  if (account.status === "on" && account.sync !== "signin") return <div className="page settings"><h1>Ya has entrado</h1><p>{account.email}</p><div className="choices"><Link className="button primary" href="/">Ir a Inicio</Link><Link className="button" href={hrefOf("cuenta")}>Ver mi cuenta</Link></div></div>;
  const own = !hasExamples(snapshot) && Object.keys(snapshot.tasks).length + Object.keys(snapshot.habits).length + Object.keys(snapshot.notes).length > 0;
  return (
    <div className="page settings account-page"><h1>{TITLES[view]}</h1>
      {view === "crear" && <p>Es opcional: sin ella, Nexto funciona entero en este navegador. Con ella, lo tuyo está también en tus otros aparatos.</p>}
      {sent ? <div className="setting" role="status"><p><strong>Mira tu correo.</strong> {view === "crear" ? "Si esa dirección aún no tenía cuenta, te he enviado un enlace para confirmarla." : "Si esa dirección tiene cuenta, te he enviado un enlace para poner una contraseña nueva."}</p><p className="hint">Puede tardar un minuto. Si no llega, mira en el correo no deseado.</p></div>
        : <form className="account-form" onSubmit={async (event) => {
          event.preventDefault(); setBusy(true);
          const reply = await enterAccount(view === "recuperar" ? { do: "forgot", email } : { do: view === "crear" ? "create" : "enter", email, password });
          setBusy(false);
          if (reply.problem) return setProblem(reply.problem);
          if (reply.sent) return setSent(true);
          notify("Dentro. Tus datos ya están al día."); router.push("/");
        }}>
          <Field id="correo" label="Tu correo" type="email" auto="email" value={email} onChange={(value) => { setEmail(value); setProblem(""); }} />
          {view !== "recuperar" && <Field id="clave" label="Tu contraseña" type="password" auto={view === "crear" ? "new-password" : "current-password"} value={password} hint={view === "crear" ? "Diez caracteres o más. Tres o cuatro palabras sueltas van bien." : undefined} onChange={(value) => { setPassword(value); setProblem(""); }} />}
          {problem && <p className="composer-error" role="alert">{problem}</p>}
          <button type="submit" className="button primary" disabled={busy}>{busy ? "Un momento…" : { entrar: "Entrar", crear: "Crear la cuenta", recuperar: "Enviarme un enlace" }[view]}</button>
          {view !== "recuperar" && own && account.status === "out" && <p className="hint">Lo que ya tienes en este navegador se sumará a tu cuenta. No se borra nada.</p>}
          {view === "crear" && <p className="hint">Antes de crearla, mira <Link href="/privacidad">qué se guarda y quién podría verlo</Link>.</p>}
        </form>}
      <p className="account-other">{view !== "entrar" && <Link href="/cuenta">Ya tengo cuenta</Link>}{view === "entrar" && <><Link href="/cuenta?ver=crear">Crear una cuenta</Link><Link href="/cuenta?ver=recuperar">No recuerdo la contraseña</Link></>}</p>
    </div>
  );
}
