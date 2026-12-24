"use client";
import { useRef } from "react";
import { useApp } from "@/state/app-store";

/** Only offered for what is already archived. Says what is lost before doing it. */
export function DeleteForever({ id, name, project = false, onDone }: { id: string; name: string; project?: boolean; onDone?: () => void }) {
  const remove = useApp((state) => state.deleteForever);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="text-button" aria-label={`Eliminar «${name}» para siempre`} onClick={() => dialog.current?.showModal()}>Eliminar</button>
      <dialog ref={dialog} className="dialog" aria-label={`Eliminar «${name}»`}>
        <h2>¿Eliminar «{name}» para siempre?</h2>
        <p>{project ? "Desaparecen el proyecto y sus notas. Sus tareas se quedan, sin proyecto." : "Desaparecen la tarea, sus pasos, sus notas y sus ratos en el calendario."} No se puede deshacer.</p>
        <div className="choices"><button type="button" className="button primary" onClick={() => { dialog.current?.close(); remove(id); onDone?.(); }}>Eliminar para siempre</button><button type="button" className="button" autoFocus onClick={() => dialog.current?.close()}>Dejarla en el archivo</button></div>
      </dialog>
    </>
  );
}
