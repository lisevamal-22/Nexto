import { z } from "zod";
import { isJson, isOwn, readBody } from "@/ai/guard";
import { COLLECTIONS } from "@/domain/types";
import { accountsOn, call, cookieOf, renewed } from "@/server/accounts";
import { answer, failed } from "@/server/reply";

export const dynamic = "force-dynamic";
/** Below what the host lets through in one go. */
const MAX = 4_000_000;
const id = z.string().min(1).max(200), rev = z.string().max(200);
const Asked = z.discriminatedUnion("do", [
  z.object({ do: z.literal("pull"), epoch: z.uuid().nullable(), since: z.number().int().min(0) }),
  z.object({ do: z.literal("push"), epoch: z.uuid(), format: z.number().int().min(1).max(1000), records: z.array(z.object({ collection: z.enum(COLLECTIONS), id, rev, was: rev.nullable(), body: z.record(z.string(), z.unknown()).nullable() })).min(1).max(500) }),
  z.object({ do: z.literal("empty") }),
]);

export async function POST(request: Request) {
  if (!accountsOn()) return answer({ error: "off" }, 404);
  if (!isOwn(request) || !isJson(request)) return answer({ error: "origin" }, 403);
  let cookie: string | undefined;
  try {
    const now = await renewed(request);
    if (!now) return answer({ error: "signin" }, 401, cookieOf(null));
    cookie = now.cookie;
    const body = await readBody(request, MAX), asked = Asked.safeParse(body.ok ? body.value : null);
    if (!asked.success) return answer({ error: !body.ok && body.status === 413 ? "size" : "invalid" }, !body.ok ? body.status : 400, cookie);
    const input = asked.data;
    if (input.do === "pull") return answer(await call<object>("pull", { p_epoch: input.epoch, p_since: input.since, p_limit: 500 }, now.session), 200, cookie);
    if (input.do === "push") return answer(await call<object>("push", { p_epoch: input.epoch, p_format: input.format, p_records: input.records }, now.session), 200, cookie);
    return answer({ epoch: await call<string>("empty_account", {}, now.session) }, 200, cookie);
  } catch (error) { return failed("data.failed", error, cookie); }
}
