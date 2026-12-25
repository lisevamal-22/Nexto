import { createClaudeProvider } from "@/ai/claude";
import { RequestSchema } from "@/ai/contract";
import { accountsOn, call, renewed, sessionIn, type Session } from "@/server/accounts";
import { kindOf, note } from "@/server/log";
import { doorOf, isJson, isOwn, limits, passIn, readBody, setupProblem } from "@/ai/guard";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const reply = (body: object, status = 200, cookie?: string) => Response.json(body, { status, headers: { "cache-control": "no-store", ...(cookie ? { "set-cookie": cookie } : {}) } });
const refuse = (error: string, status: number, cookie?: string) => reply({ error }, status, cookie);
const hasKey = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
let warned = false;

export function GET(request: Request) {
  // Where there are accounts, whoever has signed in can use the AI, with their own limit. No code is needed.
  if (accountsOn() && hasKey()) return reply({ mode: sessionIn(request) ? "ai" : "locked", code: false, account: true });
  const problem = setupProblem(process.env);
  if (problem && !warned) { warned = true; note("warn", "ai.setup", { problem }); }
  const door = doorOf(passIn(request), process.env, Date.now());
  return Response.json({ mode: door === "open" ? "ai" : door, code: door !== "demo" && !!process.env.ACCESS_CODE }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  if (!isOwn(request)) return refuse("origin", 403);
  let session: Session | null = null, cookie: string | undefined;
  if (accountsOn() && hasKey()) {
    const now = await renewed(request).catch(() => undefined);
    if (now === undefined) return refuse("unavailable", 503);
    if (!now) return refuse("locked", 401);
    ({ session, cookie } = now);
  } else {
    const door = doorOf(passIn(request), process.env, Date.now());
    if (door !== "open") return refuse(door, door === "demo" ? 503 : 401);
  }
  if (!isJson(request)) return refuse("type", 415, cookie);
  const body = await readBody(request);
  if (!body.ok) return refuse(body.status === 413 ? "size" : "invalid", body.status, cookie);
  const input = RequestSchema.safeParse(body.value);
  if (!input.success) return refuse("invalid", 400, cookie);
  const over = limits.use(process.env, Date.now());
  if (over) return refuse(over, 429, cookie);
  if (session) {
    // Without knowing how much has been used, nothing is spent.
    const may = await call<string>("use_ai", {}, session).catch(() => "unavailable");
    if (may !== "ok") { note("warn", "ai.held", { why: may }); return refuse(may === "unavailable" ? may : "day", may === "unavailable" ? 503 : 429, cookie); }
  }
  const began = Date.now(), spent = { input: 0, output: 0 };
  try {
    const provider = createClaudeProvider((input, output) => { spent.input += input; spent.output += output; });
    switch (input.data.action) {
      case "converse": return reply(await provider.converse(input.data), 200, cookie);
      case "smaller": return reply(await provider.smaller(input.data), 200, cookie);
      case "comment": return reply(await provider.comment(input.data), 200, cookie);
      case "decompose": return reply(await provider.decompose(input.data), 200, cookie);
    }
  } catch (error) {
    // Only the kind of failure is logged, never what the person wrote.
    note("error", "ai.failed", { kind: kindOf(error), ms: Date.now() - began });
    return refuse("unavailable", 502, cookie);
  } finally {
    if (spent.input) note("info", "ai.used", { action: input.data.action, ...spent, ms: Date.now() - began });
    if (session && spent.input) await call("note_ai", { p_input: spent.input, p_output: spent.output }, session).catch(() => {});
  }
}
