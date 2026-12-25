"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { NewPassword } from "@/components/settings/Account";
import { useApp } from "@/state/app-store";

const TEXT = { signup: ["Confirma tu correo", "Un toque y tu cuenta queda lista.", "Confirmar y entrar"], recovery: ["Cambia tu contraseña", "Primero compruebo el enlace.", "Seguir"], invite: ["Te han invitado a Nexto", "Primero compruebo el enlace. Después eliges tu contraseña.", "Aceptar la invitación"] } as const;
type Kind = keyof typeof TEXT;
/**
 * Where the links of the e-mails arrive. What opens the account comes after the #, which browsers send to no server, and it is
 * only used with a click: some e-mail programs open every link to check it, and would use it up.
 */
export default function FromMail() {
  const { openAccountLink, notify } = useApp(), router = useRouter();
  const [link, setLink] = useState<{ kind: Kind; token: string } | null | undefined>(undefined), [state, setState] = useState<"" | "busy" | "choose">(""), [problem, setProblem] = useState("");
  useEffect(() => {
    const parts = new URLSearchParams(location.hash.slice(1)), kind = parts.get("c") ?? "", token = parts.get("t");
    setLink(kind in TEXT && token ? { kind: kind as Kind, token } : null);
    // It is not left in the history.
    history.replaceState(history.state, "", location.pathname);
  }, []);
  if (link === undefined) return <div className="page settings" />;
  const done = (words: string) => { notify(words); router.push("/"); };
  if (!link || problem) return <div className="page settings account-page"><h1>Ese enlace no ha funcionado</h1><p role="alert">{problem || "Está incompleto. Cópialo entero desde el correo o pide otro."}</p><div className="choices"><Link className="button primary" href="/cuenta">Ir a Entrar</Link><Link className="button" href="/cuenta?ver=recuperar">Pedir otro</Link></div></div>;
  const [title, text, action] = TEXT[link.kind];
  if (state === "choose") return <div className="page settings account-page"><h1>Elige tu contraseña</h1><NewPassword byLink onDone={() => router.push("/")} /></div>;
  return <div className="page settings account-page"><h1>{title}</h1><p>{text}</p><div className="choices"><button type="button" className="button primary" disabled={state === "busy"} onClick={async () => { setState("busy"); const reply = await openAccountLink(link.kind, link.token); if (reply.problem) return setProblem(reply.problem); if (reply.choose) setState("choose"); else done("Correo confirmado. Ya estás dentro."); }}>{state === "busy" ? "Un momento…" : action}</button></div></div>;
}
