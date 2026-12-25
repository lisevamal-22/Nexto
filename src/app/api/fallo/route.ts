import { z } from "zod";
import { isJson, isOwn, readBody } from "@/ai/guard";
import { accountsOn } from "@/server/accounts";
import { note } from "@/server/log";

export const dynamic = "force-dynamic";
const Failed = z.object({ where: z.string().regex(/^\/[a-z-]{0,30}$/), what: z.string().regex(/^\w{1,60}$/), at_line: z.string().regex(/^[\w.~-]{1,80}:\d+:\d+$/).nullable() });
let minute = 0, told = 0;
/** A failure in somebody's browser: what kind and where in the code. Not who, nor a word of theirs. Only where there are accounts. */
export async function POST(request: Request) {
  if (accountsOn() && isOwn(request) && isJson(request)) {
    const now = Math.floor(Date.now() / 60_000);
    if (now !== minute) { minute = now; told = 0; }
    const body = await readBody(request, 1_000), read = Failed.safeParse(body.ok ? body.value : null);
    // A page that fails without stopping must not fill the log.
    if (read.success && told++ < 30) note("error", "browser.failed", read.data);
  }
  return new Response(null, { status: 204 });
}
