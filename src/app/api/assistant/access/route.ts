import { cookieFor, doorOf, isCode, isJson, isOwn, limits, passFor, readBody } from "@/ai/guard";

export const dynamic = "force-dynamic";
const answer = (body: object, status: number, cookie?: string) => Response.json(body, { status, headers: { "cache-control": "no-store", ...(cookie ? { "set-cookie": cookie } : {}) } });

/** Changes the code for a signed pass that only the browser keeps and no page can read. */
export async function POST(request: Request) {
  if (!isOwn(request) || !isJson(request)) return answer({ error: "origin" }, 403);
  const now = Date.now();
  if (doorOf(undefined, process.env, now) !== "locked") return answer({ error: "demo" }, 503);
  if (!limits.mayTry(now)) return answer({ error: "wait" }, 429);
  const body = await readBody(request, 1_000);
  const code = body.ok && typeof body.value === "object" && body.value !== null ? (body.value as { code?: unknown }).code : null;
  if (typeof code !== "string" || !isCode(code, process.env)) { limits.missed(now); return answer({ error: "code" }, 401); }
  return answer({ mode: "ai" }, 200, cookieFor(passFor(process.env, now), process.env));
}
export function DELETE(request: Request) {
  if (!isOwn(request)) return answer({ error: "origin" }, 403);
  return answer({ mode: "locked" }, 200, cookieFor("", process.env, 0));
}
