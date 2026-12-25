import type { z } from "zod";
import type { AssistantRequest } from "./contract";

/** Why the assistant could not answer. `reason` is a word of ours, never what the server wrote. */
export class AssistantError extends Error {
  constructor(readonly reason: "locked" | "minute" | "day" | "offline" | "unavailable") { super(`assistant: ${reason}`); this.name = "AssistantError"; }
}
const JSON_TYPE = { "content-type": "application/json" };
/** Browser side of the assistant. Throws when the reply is missing or invalid. */
export async function askAssistant<Schema extends z.ZodType>(request: AssistantRequest, schema: Schema, signal?: AbortSignal): Promise<z.infer<Schema>> {
  const limit = AbortSignal.timeout(62_000);
  const response = await fetch("/api/assistant", { method: "POST", headers: JSON_TYPE, body: JSON.stringify(request), signal: signal ? AbortSignal.any([signal, limit]) : limit })
    .catch((error) => { throw signal?.aborted ? error : new AssistantError(navigator.onLine ? "unavailable" : "offline"); });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({ error: "" })) as { error?: string };
    throw new AssistantError(response.status === 401 ? "locked" : error === "minute" || error === "day" ? error : "unavailable");
  }
  return schema.parse(await response.json());
}
export type Door = "demo" | "locked" | "ai";
const DOOR = "nexto-ia";
/** Without connection there is no way to know, so it is what it was the last time: never the demo without having asked. */
export async function readDoor(): Promise<{ mode: Door; code: boolean; account?: boolean }> {
  try {
    const door = await fetch("/api/assistant").then((reply) => reply.json()) as { mode: Door; code: boolean; account?: boolean };
    localStorage.setItem(DOOR, JSON.stringify(door));
    return door;
  } catch {
    try { const known = JSON.parse(localStorage.getItem(DOOR) ?? "null"); if (["ai", "locked"].includes(known?.mode)) return { mode: known.mode, code: !!known.code, account: !!known.account }; } catch { /* Nothing kept. */ }
    return { mode: "demo", code: false };
  }
}
/** Null when the code opens it. */
export async function sendCode(code: string): Promise<string | null> {
  const reply = await fetch("/api/assistant/access", { method: "POST", headers: JSON_TYPE, body: JSON.stringify({ code }) }).catch(() => null);
  if (reply?.ok) return null;
  return reply?.status === 401 ? "Ese código no es. Revísalo y prueba otra vez." : reply?.status === 429 ? "Demasiados intentos seguidos. Espera un cuarto de hora y prueba otra vez." : "No he podido comprobarlo ahora. Prueba dentro de un momento.";
}
export const closeDoor = () => fetch("/api/assistant/access", { method: "DELETE" }).then((reply) => reply.ok).catch(() => false);
