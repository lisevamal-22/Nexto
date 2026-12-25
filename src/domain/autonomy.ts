import { preferencesOf } from "./preferences";
import type { Action, Snapshot } from "./types";

/**
 * What the assistant does alone, in the words of the settings page. Each row can be turned into a question. There is
 * no way to go in the other direction: what `actions.ts` marks as "confirm" stays so, whatever is stored here.
 */
export const ALONE: { key: string; text: string; types: Action["type"][] }[] = [
  { key: "create", text: "Guardar tareas sencillas que le cuentas, con su área y su duración", types: ["create"] },
  { key: "record", text: "Apuntar lo que dices que has hecho, en tareas y hábitos", types: ["complete", "progress", "habit_log"] },
  { key: "steps", text: "Dividir una tarea en pasos pequeños cuando se lo pides", types: ["steps"] },
  { key: "plan", text: "Poner o quitar una tarea del calendario el día que dices", types: ["plan", "unplan", "postpone"] },
  { key: "label", text: "Poner etiquetas, importancia o marcar que estás con algo", types: ["tag", "prioritize", "start"] },
  { key: "habit", text: "Crear un hábito cuando dices cada cuánto", types: ["habit"] },
  { key: "remind", text: "Poner o quitar el aviso de una tarea", types: ["task_remind"] },
  { key: "look", text: "Cambiar el tema o el tamaño de letra, y silenciar avisos un rato", types: ["look", "silence"] },
];
export const ALWAYS_ASKS = [
  "Cambiar o quitar una fecha límite", "Mover o quitar una cita", "Archivar o dejar para luego algo con fecha", "Hacer que una tarea espere a otra", "Unir dos tareas que parecen la misma",
  "Crear, cerrar o pausar proyectos, y meter tareas en ellos", "Hacer que algo se repita", "Cambiar la frecuencia, la cantidad o el aviso de un hábito", "Crear o cambiar una rutina", "Recordar algo de ti para siempre",
];
export const NEVER_ALONE = "Enviar mensajes, confirmar citas, comprar o hacer cualquier cosa fuera de Nexto no está a su alcance. Si algún día lo está, te lo pedirá cada vez.";

export const asksFirst = (type: Action["type"], snapshot: Pick<Snapshot, "preferences">) => { const { askFirst } = preferencesOf(snapshot); return askFirst.length > 0 && ALONE.some((row) => askFirst.includes(row.key) && row.types.includes(type)); };
