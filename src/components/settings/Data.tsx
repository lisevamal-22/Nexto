"use client";
import { useEffect, useRef, useState } from "react";
import { clearErrors, readErrors, type Failed } from "@/data/errors";
import { canUndo } from "@/domain/changes";
import { dayOf, momentText, relativeDay } from "@/domain/dates";
import type { CollectionName } from "@/domain/types";
import { hasExamples, preferencesOf, useApp } from "@/state/app-store";
import { RawDownload } from "../Failed";
import { saveFile } from "../save-file";
import { AccountSetting } from "./Account";
import { ReportSetting, UsageSetting } from "./Feedback";
import { useNotificationPermission } from "./Notifications";
import { More, Setting } from "./parts";

const KINDS: [string, CollectionName[], string][] = [
  ["Tareas, proyectos y calendario", ["tasks", "projects", "blocks"], "Lo que tienes por hacer y cuándo"], ["Notas e ideas", ["notes"], "Lo que has apuntado sin que sea una tarea"], ["Conversación", ["messages"], "Lo que has hablado con el asistente"],
  ["Hábitos y rutinas", ["habits", "habitLogs", "routines", "routineLogs"], "Qué practicas y cuándo lo hiciste"], ["Lo que vas haciendo", ["events"], "Para tu análisis y para proponerte mejor"], ["Lo que recuerdo de ti", ["memories", "insights"], "Preferencias y observaciones que has aceptado o descartado"],
  ["Ajolote y puntos", ["rewards", "room"], "Su cuarto, tus puntos y tus logros"], ["Avisos", ["notices"], "Los que ya te han llegado, un mes"], ["Configuración", ["preferences"], "Todo lo que eliges aquí, con tu nombre y tu foto"],
];
const GETS: [string, string][] = [
  ["Al hablar con el asistente", "Lo que escribes, los últimos cuatro mensajes, el tono, la energía que has dicho y el día de hoy. De las tareas relacionadas, su título, su fecha y si están en marcha. De los proyectos y hábitos de los que hablas, su nombre, y en los hábitos también la frecuencia y si hoy están hechos. Y las preferencias que has aceptado."],
  ["Al pedir algo más pequeño o dividir una tarea", "El título de esa tarea y, para hacerla más pequeña, el paso en el que estás."],
  ["Al preguntar por tu progreso, si dejas que comente", "La pregunta, el periodo y los totales de esa respuesta, sin nombres."],
];
/** Far above what years of use take up. */
const MAX_COPY = 50_000_000;
const NEVER = "Nunca recibe tu nombre, tu foto, tus avisos, tu configuración, tus notas, tu calendario, tu historial ni tus otras tareas.";

export function DataSettings() {
  const app = useApp(), { snapshot, mode, log } = app, { lastCopy } = preferencesOf(snapshot);
  const picker = useRef<HTMLInputElement>(null), [copy, setCopy] = useState<string | null>(null);
  const download = () => saveFile(app.exportCopy(), `nexto-${dayOf(new Date())}.json`, "application/json");
  const choose = async (file: File | undefined) => { if (!file) return; if (file.size > MAX_COPY) return app.notify("Ese archivo es demasiado grande para ser una copia de Nexto. No he cambiado nada."); setCopy(await file.text()); };
  return (
    <>
      <AccountSetting />
      <Setting id="lo-que-hay"><div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Qué</th><th scope="col">Cuánto</th><th scope="col">Para qué</th></tr></thead><tbody>{KINDS.map(([name, collections, why]) => <tr key={name}><th scope="row">{name}</th><td>{collections.reduce((sum, key) => sum + (key === "notices" ? Object.values(snapshot.notices).filter((notice) => !notice.removed).length : Object.keys(snapshot[key]).length), 0)}</td><td>{why}</td></tr>)}</tbody></table></div></Setting>
      <Setting id="lo-que-sale">{mode === "demo" ? <p><strong>Ahora mismo, nada.</strong> No hay ninguna IA conectada, así que el asistente trabaja dentro de este navegador. Si algún día la conectas, recibiría esto:</p> : <p>La IA está conectada. Recibe solo esto, y solo en estos momentos:</p>}<dl className="gets">{GETS.map(([moment, what]) => <div key={moment}><dt>{moment}</dt><dd>{what}</dd></div>)}</dl><p>{NEVER} Si pides ayuda urgente, ese mensaje no se envía a ningún sitio.</p></Setting>
      <Setting id="copia"><p>{lastCopy ? `La última la descargaste ${relativeDay(dayOf(new Date(lastCopy)), dayOf(new Date()))}.` : "Todavía no has descargado ninguna."} No va cifrada, así que guárdala en un sitio tuyo.</p>
        {copy === null ? <div className="choices"><button type="button" className="button" onClick={download}>Descargar una copia</button><button type="button" className="button" onClick={() => picker.current?.click()}>Recuperar desde un archivo</button></div>
          : <div className="item-ask"><p>Lo que hay ahora en Nexto se cambia entero por lo de ese archivo{app.account.status === "on" && ", también en tu cuenta y en tus otros aparatos"}. No se puede deshacer.</p><div className="choices"><button type="button" className="button primary" onClick={() => { void app.importCopy(copy); setCopy(null); }}>Cambiar mis datos</button><button type="button" className="button" onClick={() => setCopy(null)}>Dejar los que tengo</button></div></div>}
        <input ref={picker} type="file" accept="application/json,.json" hidden aria-label="Archivo de copia" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void choose(file); }} /></Setting>
      <Protect />
      <ReportSetting />
      <Setting id="borrar"><Erase download={download} examples={hasExamples(snapshot)} /></Setting>
      <More><UsageSetting /><BrowserPermissions /><Setting id="registro">{log.length ? <ol className="rows log">{log.slice(0, 100).map((entry) => <li key={entry.id}><span>{entry.summary}<small>{entry.actor === "assistant" ? "Asistente" : "Tú"}, {momentText(new Date(entry.at))}. {entry.why}</small></span>{entry.undone ? <small>Deshecho</small> : canUndo(snapshot, entry) ? <button type="button" className="button" onClick={() => app.undo(entry.id)}>Deshacer</button> : <small>Hay cambios posteriores</small>}</li>)}</ol> : <p className="muted">Aquí verás cada cambio, por qué se hizo y cómo deshacerlo.</p>}</Setting><Setting id="fallos"><Errors /></Setting></More>
    </>
  );
}

/** What has failed, to be able to say it to whoever helps. It never leaves by itself. */
function Errors() {
  const [list, setList] = useState<Failed[]>([]);
  useEffect(() => setList(readErrors()), []);
  return <>{list.length ? <><ol className="rows log">{list.map((item, index) => <li key={index}><span>{item.what} en {item.where}<small>{momentText(new Date(item.at))}{item.at_line ? `. ${item.at_line}` : ""}</small></span></li>)}</ol><button type="button" className="button" onClick={() => { clearErrors(); setList([]); }}>Vaciar la lista</button></> : <p className="muted">Nada ha fallado.</p>}<RawDownload /></>;
}
function Protect() {
  const [state, setState] = useState<"unknown" | "yes" | "no" | "missing">("unknown"), [asked, setAsked] = useState(false);
  useEffect(() => { if (!navigator.storage?.persisted) setState("missing"); else void navigator.storage.persisted().then((yes) => setState(yes ? "yes" : "no")); }, []);
  const ask = async () => { const yes = await navigator.storage.persist().catch(() => false); setAsked(true); setState(yes ? "yes" : "no"); };
  return <Setting id="proteger">{state === "missing" ? <p>Este navegador no permite pedírselo. Una copia de vez en cuando te cubre.</p> : state === "yes" ? <p role="status">El navegador ha dicho que sí: no los borrará por su cuenta.</p> : <><p role="status">{asked ? "El navegador ha dicho que no por ahora. Suele cambiar de idea cuando usas más la página o la guardas en favoritos." : "Ahora mismo el navegador podría borrarlos si se queda sin sitio."}</p><button type="button" className="button" onClick={() => void ask()}>Pedírselo</button></>}</Setting>;
}
function BrowserPermissions() {
  const notices = useNotificationPermission(), [mic, setMic] = useState("prompt");
  useEffect(() => { navigator.permissions?.query({ name: "microphone" as PermissionName }).then((status) => { setMic(status.state); status.onchange = () => setMic(status.state); }).catch(() => setMic("unknown")); }, []);
  const text = { granted: "Permitido", denied: "Bloqueado", default: "Sin pedir", prompt: "Sin pedir", missing: "Este navegador no las tiene", unknown: "El navegador no lo dice" } as Record<string, string>;
  return <Setting id="permisosnavegador"><ul className="rows"><li><span>Notificaciones<small>Para avisar fuera de la pestaña</small></span><span>{text[notices]}</span></li><li><span>Micrófono<small>Para dictar. El dictado lo hace el navegador, y algunos envían la voz a su fabricante</small></span><span>{text[mic]}</span></li></ul><p className="hint">Se cambian en el navegador, normalmente en el icono que hay junto a la dirección de esta página.</p></Setting>;
}

function Erase({ download, examples }: { download: () => void; examples: boolean }) {
  const app = useApp(), { snapshot } = app;
  const [asking, setAsking] = useState<string | null>(null), [step, setStep] = useState(0);
  const parts: [string, string, string, () => void, boolean][] = [
    ["ejemplos", "Borrar datos de ejemplo", "", app.deleteExamples, examples],
    ["conversacion", "Borrar conversación", "Se borra toda la conversación y no se puede deshacer.", app.deleteHistory, Object.keys(snapshot.messages).length > 0],
    ["memoria", "Borrar lo que recuerdas de mí", "Se borran las preferencias que has aceptado y las observaciones guardadas.", app.forgetAll, Object.keys(snapshot.memories).length + Object.keys(snapshot.insights).length > 0],
    ["avisos", "Borrar avisos", "Se vacía la campana y no se puede deshacer. Los que tengas puestos para más adelante siguen.", app.deleteNotices, Object.values(snapshot.notices).some((notice) => !notice.removed)],
  ];
  return <>
    <ul className="erase">{parts.filter(([, , , , there]) => there).map(([key, name, ask, run]) => <li key={key}>{asking === key ? <div className="item-ask"><p>{ask}</p><div className="choices"><button type="button" className="button" onClick={() => { run(); setAsking(null); }}>{name}</button><button type="button" className="button quiet" onClick={() => setAsking(null)}>Cancelar</button></div></div> : <button type="button" className="button" onClick={() => (ask ? setAsking(key) : run())}>{name}</button>}</li>)}</ul>
    <div className="erase-all">{step === 0 ? <button type="button" className="button danger" onClick={() => setStep(1)}>Borrar todo</button>
      : step === 1 ? <div className="item-ask" role="group" aria-label="Borrar todo"><p>Se van tus tareas, proyectos, hábitos, rutinas, la conversación, tus puntos, el cuarto del ajolote y la configuración. Nexto se queda como el primer día.</p><p>Se borra de este navegador{app.account.status === "on" && ", de tu cuenta y de tus otros aparatos. La cuenta sigue, vacía"}. Las copias que hayas descargado y lo que ya se envió a la IA no se pueden borrar desde aquí.</p><div className="choices"><button type="button" className="button" onClick={download}>Descargar antes una copia</button><button type="button" className="button danger" onClick={() => setStep(2)}>Seguir y borrar</button><button type="button" className="button quiet" onClick={() => setStep(0)}>Cancelar</button></div></div>
        : <div className="item-ask" role="alertdialog" aria-label="Confirmar que se borra todo"><p><strong>¿Seguro? Esto no se puede deshacer.</strong></p><div className="choices"><button type="button" className="button primary" autoFocus onClick={() => setStep(0)}>No, dejarlo todo</button><button type="button" className="button danger" onClick={() => void app.deleteEverything()}>Sí, borrarlo todo</button></div></div>}</div>
  </>;
}
