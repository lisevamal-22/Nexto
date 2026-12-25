import "server-only";
import { Refused } from "./accounts";
import { kindOf, note } from "./log";

export const answer = (body: object, status = 200, cookie?: string) => Response.json(body, { status, headers: { "cache-control": "no-store", ...(cookie ? { "set-cookie": cookie } : {}) } });
/** A word of ours for each failure. What the database said stays here. */
export function failed(event: string, error: unknown, cookie?: string) {
  if (error instanceof Refused) {
    if (error.status === 401 || error.status === 403 || error.code === "28000") return answer({ error: "signin" }, 401, cookie);
    if (error.status === 429) return answer({ error: "wait" }, 429, cookie);
    if (error.code === "53100") return answer({ error: "full" }, 409, cookie);
    if (error.status > 0 && error.status < 500) { note("warn", event, { status: error.status, code: error.code }); return answer({ error: "invalid" }, 400, cookie); }
    return answer({ error: "unavailable" }, 503, cookie);
  }
  note("error", event, { kind: kindOf(error) });
  return answer({ error: "unavailable" }, 503, cookie);
}
