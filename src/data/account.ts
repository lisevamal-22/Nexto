/** Browser side of the account. The password goes through here and is kept nowhere. */
export const REPORT_KINDS = ["fallo", "lio", "ia", "falta", "lento", "aspecto", "idea", "bien"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];
export type Asked =
  | { do: "enter"; who: string; password: string; keep: boolean } | { do: "create"; email: string; password: string; handle: string; keep: boolean } | { do: "forgot"; email: string } | { do: "link"; kind: "signup" | "recovery" | "invite"; token: string; keep: boolean }
  | { do: "password"; password: string; old?: string } | { do: "leave" } | { do: "delete"; password: string } | { do: "report"; kind: ReportKind; text: string; details?: Record<string, string> };
export interface Person { id: string; email: string; handle: string }
/** `error` is a word of ours, never what a server wrote. */
export interface Answer { error?: string; person?: Person | null; sent?: boolean; choose?: boolean }
const KNOWN = "nexto-cuenta", KEEP = "nexto-seguir", OPEN = "nexto-abierta";
/** Whether the session stays after closing the browser. A mark that goes with the browser tells apart "still open" from "closed and back", even without connection. */
export function rememberHere(keep: boolean) { try { localStorage.setItem(KEEP, keep ? "1" : "0"); document.cookie = `${OPEN}=1; Path=/; SameSite=Strict`; } catch { /* It will ask again. */ } }
export const staysOpen = () => { try { return localStorage.getItem(KEEP) === "1"; } catch { return false; } };
export const stillOpen = () => staysOpen() || document.cookie.split("; ").includes(`${OPEN}=1`);
export const closeHere = () => { document.cookie = `${OPEN}=; Path=/; Max-Age=0; SameSite=Strict`; };
/** There are accounts here, so what fails can be told to whoever keeps this running. */
export const hasServer = () => { try { return localStorage.getItem(KNOWN) === "1"; } catch { return false; } };
/** Null when there is no answer: without connection there is no way to know. */
export async function readAccount(): Promise<{ on: boolean; trial: boolean; person: Person | null } | null> {
  const reply = await fetch("/api/cuenta").catch(() => null);
  if (!reply?.ok) return null;
  const known = await reply.json().catch(() => null) as { on: boolean; trial: boolean; person: Person | null } | null;
  try { if (known?.on) localStorage.setItem(KNOWN, "1"); else localStorage.removeItem(KNOWN); } catch { /* Only a hint. */ }
  return known;
}
export async function askAccount(asked: Asked): Promise<Answer> {
  const reply = await fetch("/api/cuenta", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(asked), signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (!reply) return { error: "offline" };
  const answer = await reply.json().catch(() => ({})) as Answer;
  return reply.ok ? answer : { error: answer.error ?? "unavailable" };
}
