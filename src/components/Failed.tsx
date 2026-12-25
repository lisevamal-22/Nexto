"use client";
import { useState } from "react";
import { createBrowserStore, type Failure } from "@/data/store";
import { dayOf } from "@/domain/dates";
import { saveFile } from "./save-file";

const WHY: Record<Failure, [string, string]> = {
  denied: ["Este navegador no me deja guardar", "Suele pasar en las ventanas privadas o cuando están bloqueados los datos de los sitios. Ábrelo en una ventana normal y vuelve a probar."],
  full: ["No queda espacio en este dispositivo", "Tus datos siguen guardados, pero hace falta un poco de sitio para abrirlos. Libera espacio y vuelve a probar."],
  newer: ["Tus datos son de una versión más nueva de Nexto", "Siguen guardados y no los he tocado. Ábrelos con la versión más nueva, o descárgalos tal como están."],
  damaged: ["No puedo abrir tus datos", "Puede que algo se haya dañado. No he borrado nada. Vuelve a probar y, si sigue igual, descárgalos tal como están."],
};
/** Works without the app: it reads what is stored, whatever its version. */
export function RawDownload({ className = "button" }: { className?: string }) {
  const [state, setState] = useState<"" | "done" | "failed">("");
  const download = () => createBrowserStore().raw().then((text) => { saveFile(text, `nexto-tal-como-esta-${dayOf(new Date())}.json`, "application/json"); setState("done"); }).catch(() => setState("failed"));
  return <><button type="button" className={className} onClick={() => void download()}>Descargar mis datos tal como están</button>{state && <p role="status">{state === "done" ? "Descargado. Guárdalo en un sitio tuyo: no va cifrado." : "Este navegador no me deja leerlos."}</p>}</>;
}
export function OpenFailed({ failure }: { failure: Failure }) {
  const [title, text] = WHY[failure];
  return <div className="page notice"><h1>{title}</h1><p>{text}</p><div className="choices"><button type="button" className="button primary" onClick={() => location.reload()}>Volver a probar</button>{failure !== "denied" && <RawDownload />}</div></div>;
}
/** A screen that has failed. Everything saved is still there. */
export function ScreenFailed({ retry }: { retry: () => void }) {
  return <div className="page notice"><h1>Esta pantalla ha fallado</h1><p>Lo que tenías guardado sigue ahí. Puedes volver a probar o seguir por otro sitio.</p><div className="choices"><button type="button" className="button primary" onClick={retry}>Volver a probar</button><a className="button" href="/">Ir a Inicio</a><RawDownload /></div></div>;
}
