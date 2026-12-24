import { createClaudeProvider, hasCredentials } from "@/ai/claude";
import { RequestSchema } from "@/ai/contract";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export function GET() {
  return Response.json({ mode: hasCredentials() ? "ai" : "demo" });
}

export async function POST(request: Request) {
  if (!hasCredentials()) return Response.json({ error: "demo" }, { status: 503 });
  const input = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "invalid" }, { status: 400 });
  try {
    const provider = createClaudeProvider();
    return Response.json(input.data.action === "organize" ? await provider.organize(input.data) : await provider.smaller(input.data));
  } catch (error) {
    // Only the kind of failure is logged, never what the person wrote.
    console.error("assistant failed:", error instanceof Error ? error.constructor.name : "unknown");
    return Response.json({ error: "unavailable" }, { status: 502 });
  }
}
