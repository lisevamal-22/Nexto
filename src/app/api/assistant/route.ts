import { createClaudeProvider } from "@/ai/claude";
import { RequestSchema } from "@/ai/contract";
import { doorOf, isJson, isOwn, limits, passIn, readBody, setupProblem } from "@/ai/guard";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const refuse = (error: string, status: number) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
let warned = false;

export function GET(request: Request) {
  const problem = setupProblem(process.env);
  if (problem && !warned) { warned = true; console.warn(problem); }
  const door = doorOf(passIn(request), process.env, Date.now());
  return Response.json({ mode: door === "open" ? "ai" : door, code: door !== "demo" && !!process.env.ACCESS_CODE }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  if (!isOwn(request)) return refuse("origin", 403);
  const door = doorOf(passIn(request), process.env, Date.now());
  if (door !== "open") return refuse(door, door === "demo" ? 503 : 401);
  if (!isJson(request)) return refuse("type", 415);
  const body = await readBody(request);
  if (!body.ok) return refuse(body.status === 413 ? "size" : "invalid", body.status);
  const input = RequestSchema.safeParse(body.value);
  if (!input.success) return refuse("invalid", 400);
  const over = limits.use(process.env, Date.now());
  if (over) return refuse(over, 429);
  try {
    const provider = createClaudeProvider();
    switch (input.data.action) {
      case "converse": return Response.json(await provider.converse(input.data));
      case "smaller": return Response.json(await provider.smaller(input.data));
      case "comment": return Response.json(await provider.comment(input.data));
      case "decompose": return Response.json(await provider.decompose(input.data));
    }
  } catch (error) {
    // Only the kind of failure is logged, never what the person wrote.
    console.error("assistant failed:", (error as { status?: number }).status ?? (error instanceof Error ? error.name : "unknown"));
    return refuse("unavailable", 502);
  }
}
