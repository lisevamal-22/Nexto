"use client";
import { useRef } from "react";
import { useApp } from "@/state/app-store";

const LOST = {
  task: "Desaparecen la tarea, sus pasos, sus notas y sus ratos en el calendario.",
  project: "Desaparecen el proyecto y sus notas. Sus tareas se quedan, sin proyecto.",
  habit: "Desaparece el hábito con todo su historial, también de sus rutinas. Los puntos se quedan.",
  routine: "Desaparece la rutina y el registro de sus días. Sus hábitos y lo que has hecho con ellos se quedan.",
};
/** Only offered for what is already archived. Says what is lost before doing it. */
export function DeleteForever({ id, name, kind = "task", onDone }: { id: string; name: string; kind?: keyof typeof LOST; onDone?: () => void }) {
  const remove = useApp((state) => state.deleteForever);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="text-button" aria-label={`Eliminar «${name}» para siempre`} onClick={() => dialog.current?.showModal()}>Eliminar</button>
      <dialog ref={dialog} className="dialog" aria-label={`Eliminar «${name}»`}>
        <h2>¿Eliminar «{name}» para siempre?</h2>
        <p>{LOST[kind]} No se puede deshacer.</p>
        <div className="choices"><button type="button" className="button primary" onClick={() => { dialog.current?.close(); remove(id); onDone?.(); }}>Eliminar para siempre</button><button type="button" className="button" autoFocus onClick={() => dialog.current?.close()}>{kind === "task" || kind === "routine" ? "Dejarla" : "Dejarlo"} en el archivo</button></div>
      </dialog>
    </>
  );
}
