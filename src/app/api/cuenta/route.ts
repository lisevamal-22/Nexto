import { z } from "zod";
import { REPORT_KINDS } from "@/data/account";
import { isJson, isOwn, readBody } from "@/ai/guard";
import { accountsOn, askNewPassword, call, cameByLink, cookieOf, emailFor, handleFree, linkCookie, mayTry, MIN_PASSWORD, openLink, personOf, Refused, renewed, sessionIn, setPassword, signIn, signOut, signUp } from "@/server/accounts";
import { handleOf, isHandle, isHeld } from "@/domain/handle";
import { note } from "@/server/log";
import { answer, failed } from "@/server/reply";

export const dynamic = "force-dynamic";
const email = z.string().trim().max(200).pipe(z.email()), password = z.string().min(MIN_PASSWORD).max(72), old = z.string().min(1).max(200);
const Asked = z.discriminatedUnion("do", [
  z.object({ do: z.literal("enter"), who: z.string().trim().min(1).max(200), password: old, keep: z.boolean() }),
  z.object({ do: z.literal("create"), email, password, handle: z.string().refine(isHandle), keep: z.boolean() }),
  z.object({ do: z.literal("forgot"), email }),
  z.object({ do: z.literal("link"), kind: z.enum(["signup", "recovery", "invite"]), token: z.string().min(10).max(300), keep: z.boolean() }),
  z.object({ do: z.literal("password"), password, old: old.optional() }),
  z.object({ do: z.literal("leave") }),
  z.object({ do: z.literal("delete"), password: old }),
  z.object({ do: z.literal("report"), kind: z.enum(REPORT_KINDS), text: z.string().trim().min(1).max(2000), details: z.record(z.string().max(40), z.string().max(300)).optional() }),
]);
const withBoth = (reply: Response, cookie: string) => { reply.headers.append("set-cookie", cookie); return reply; };

export function GET(request: Request) {
  const session = accountsOn() ? sessionIn(request) : null;
  return answer({ on: accountsOn(), trial: process.env.VERCEL_ENV === "preview" || process.env.NEXTO_TRIAL === "1", person: session && personOf(session) });
}

export async function POST(request: Request) {
  if (!accountsOn()) return answer({ error: "off" }, 404);
  if (!isOwn(request) || !isJson(request)) return answer({ error: "origin" }, 403);
  const body = await readBody(request, 20_000), asked = Asked.safeParse(body.ok ? body.value : null);
  if (!asked.success) return answer({ error: ["handle", "email", "password"].find((field) => asked.error.issues.some(({ path }) => path[0] === field)) ?? "invalid" }, 400);
  const input = asked.data;
  try {
    if (input.do === "enter" || input.do === "create" || input.do === "forgot") {
      if (!(await mayTry(request, input.do === "enter" ? handleOf(input.who) : input.email))) return answer({ error: "wait" }, 429);
      if (input.do === "enter") {
        // By e-mail or by user name. If there is no such name, it says the same as with a wrong password.
        const address = input.who.replace(/^@/, "").includes("@") ? input.who : isHandle(handleOf(input.who)) ? await emailFor(handleOf(input.who), input.password) : null;
        const session = address && await signIn(address, input.password).catch((error) => { if (error instanceof Refused && error.status === 400) return error.code; throw error; });
        if (session === "email_not_confirmed") return answer({ error: "unconfirmed" }, 401);
        if (!session || typeof session === "string") { note("warn", "account.enter_refused"); return answer({ error: "wrong" }, 401); }
        return answer({ person: personOf(session) }, 200, cookieOf({ ...session, keep: input.keep }));
      }
      if (input.do === "create") {
        if (isHeld(input.handle) || !(await handleFree(input.handle, input.email))) return answer({ error: "taken" }, 409);
        const session = await signUp(input.email, input.password, input.handle).catch((error) => { if (error instanceof Refused && ["signup_disabled", "weak_password", "user_already_exists", "email_exists"].includes(error.code)) return error.code; throw error; });
        if (session === "signup_disabled") return answer({ error: "closed" }, 403);
        if (session === "weak_password") return answer({ error: "weak" }, 400);
        // Only when the e-mail is not confirmed there is no way to hide it: without a message on its way, silence would leave them waiting.
        if (session === "user_already_exists" || session === "email_exists") return answer({ error: "exists" }, 409);
        // Whether an address already has an account is not said to whoever asks: the same answer in both cases.
        return session && typeof session === "object" ? answer({ person: personOf(session) }, 200, cookieOf({ ...session, keep: input.keep })) : answer({ sent: true });
      }
      // The same: it does not say whether there is an account.
      await askNewPassword(input.email).catch((error) => { if (!(error instanceof Refused) || error.status === 0 || error.status >= 500) throw error; });
      return answer({ sent: true });
    }
    if (input.do === "link") {
      const session = await openLink(input.kind, input.token).catch((error) => { if (error instanceof Refused && error.status >= 400 && error.status < 500 && error.status !== 429) return null; throw error; });
      if (!session) return answer({ error: "link" }, 410);
      return withBoth(answer({ person: personOf(session), choose: input.kind !== "signup" }, 200, cookieOf({ ...session, keep: input.keep })), linkCookie(input.kind === "signup" ? null : personOf(session)!.id));
    }
    if (input.do === "leave") {
      // It closes here even if nobody answers there.
      const now = await renewed(request).catch(() => null);
      if (now) await signOut(now.session, "local").catch(() => {});
      return answer({ ok: true }, 200, cookieOf(null));
    }
    const now = await renewed(request);
    if (!now) return answer({ error: "signin" }, 401, cookieOf(null));
    const { session, cookie } = now, person = personOf(session)!;
    if (input.do === "report") return (await call<boolean>("send_report", { p_kind: input.kind, p_text: input.text, p_details: input.details ?? {} }, session)) ? answer({ ok: true }, 200, cookie) : answer({ error: "wait" }, 429, cookie);
    const proven = input.do === "password" && input.old === undefined && cameByLink(request, person.id);
    if (!proven) {
      if (!(await mayTry(request, person.email))) return answer({ error: "wait" }, 429, cookie);
      const right = await signIn(person.email, input.do === "delete" ? input.password : input.old ?? "").catch((error) => { if (error instanceof Refused && error.status === 400) return null; throw error; });
      if (!right) return answer({ error: "wrong" }, 401, cookie);
      await signOut(right, "local").catch(() => {});
    }
    if (input.do === "delete") {
      await call("delete_account", {}, session);
      note("info", "account.deleted");
      return answer({ ok: true }, 200, cookieOf(null));
    }
    const weak = await setPassword(session, input.password).then(() => null, (error) => { if (error instanceof Refused && ["weak_password", "same_password"].includes(error.code)) return error.code; throw error; });
    if (weak) return answer({ error: weak === "same_password" ? "same" : "weak" }, 400, cookie);
    // Whoever had got in with the old one is out.
    await signOut(session, "others").catch(() => {});
    return withBoth(answer({ ok: true }, 200, cookie), linkCookie(null));
  } catch (error) { return failed("account.failed", error); }
}
