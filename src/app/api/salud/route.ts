import { doorOf } from "@/ai/guard";
import { accountsOn, call } from "@/server/accounts";
import { versionOf } from "@/server/log";
import { answer } from "@/server/reply";

export const dynamic = "force-dynamic";
/** For whoever watches from outside. It says whether each part answers, and nothing about anybody. */
export async function GET() {
  const data = !accountsOn() ? "off" : await call<boolean>("ping", {}).then(() => "ok", () => "down");
  const hasAi = !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) && (accountsOn() || doorOf(undefined, process.env, Date.now()) !== "demo");
  return answer({ ok: data !== "down", version: versionOf(process.env), data, ai: hasAi ? "on" : "off" }, data === "down" ? 503 : 200);
}
