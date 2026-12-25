/** The last technical failures, only in this browser. Never what was written: no titles, texts or addresses with data. */
export interface Failed { at: string; where: string; what: string; at_line: string | null }
const KEY = "nexto-errors", KEEP = 50;
export function readErrors(): Failed[] {
  try { const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(list) ? list : []; } catch { return []; }
}
/** Only the kind of error and where in the code. Its message could repeat something of the user's. */
export function describeError(error: unknown, path: string, now: Date): Failed {
  const line = error instanceof Error ? /([\w.-]+\.js):(\d+:\d+)/.exec(error.stack ?? "") : null;
  return { at: now.toISOString(), where: `/${path.split(/[?#]/)[0]!.split("/")[1] ?? ""}`, what: error instanceof Error || error instanceof DOMException ? error.name : "Error", at_line: line ? `${line[1]}:${line[2]}` : null };
}
export function recordError(error: unknown) {
  try { localStorage.setItem(KEY, JSON.stringify([describeError(error, location.pathname, new Date()), ...readErrors()].slice(0, KEEP))); } catch { /* With no space there is nothing to write on. */ }
}
export const clearErrors = () => { try { localStorage.removeItem(KEY); } catch { /* Nothing there. */ } };
