import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { isHandle } from "@/domain/handle";
import { kindOf, note } from "./log";

/**
 * Accounts and the copy of the data, in Supabase. The browser never talks to it: it talks to this server, which carries the
 * session of each person. The database decides what each one can see, so a mistake here does not open anybody else's data.
 */
type Env = Record<string, string | undefined>;
const COOKIE = "nexto-sesion", DAYS = 60;
export const MIN_PASSWORD = 10;
export const accountsOn = (env: Env = process.env) => !!env.SUPABASE_URL && !!env.SUPABASE_KEY;

export interface Session { access: string; refresh: string; until: number; /** Stays after closing the browser. */ keep?: boolean }
export interface Person { id: string; email: string; /** Without the @. Empty for whoever came with an invitation. */ handle: string }
/** `status` 0: there was no answer. */
export class Refused extends Error { constructor(readonly status: number, readonly code: string) { super(`supabase: ${status} ${code}`); this.name = "Refused"; } }

async function ask(path: string, body: unknown, access?: string, method = "POST"): Promise<unknown> {
  const reply = await fetch(`${process.env.SUPABASE_URL!.replace(/\/$/, "")}${path}`, {
    method, cache: "no-store", signal: AbortSignal.timeout(20_000), body: body === undefined ? undefined : JSON.stringify(body),
    headers: { apikey: process.env.SUPABASE_KEY!, "content-type": "application/json", ...(access ? { authorization: `Bearer ${access}` } : {}) },
  }).catch((error) => { note("error", "accounts.unreachable", { kind: kindOf(error) }); throw new Refused(0, "unreachable"); });
  const text = await reply.text();
  let value: unknown = null;
  try { value = text ? JSON.parse(text) : null; } catch { /* Not from Supabase itself: something in between. */ }
  if (reply.ok) return value;
  const said = (value ?? {}) as { error_code?: string; code?: string | number; error?: string };
  const code = String(said.error_code ?? said.code ?? said.error ?? "").slice(0, 60).replace(/[^\w.-]/g, "");
  if (reply.status >= 500 || reply.status === 429) note("error", "accounts.failed", { path: path.split("?")[0]!, status: reply.status, code });
  throw new Refused(reply.status, code);
}

// --- The session. It lives in a cookie that no page can read, so a script that got in could not take it away.
const Tokens = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1), expires_in: z.number() });
const sessionOf = (value: unknown): Session | null => { const read = Tokens.safeParse(value); return read.success ? { access: read.data.access_token, refresh: read.data.refresh_token, until: Date.now() + read.data.expires_in * 1000 } : null; };
/** Without "keep" it has no date, and the browser forgets it when it closes. */
export const cookieOf = (session: Session | null) => `${COOKIE}=${session ? Buffer.from(JSON.stringify(session)).toString("base64url") : ""}; Path=/api; ${session ? (session.keep ? `Max-Age=${DAYS * 86_400}; ` : "") : "Max-Age=0; "}HttpOnly; SameSite=Strict${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
const Kept = z.object({ access: z.string(), refresh: z.string(), until: z.number(), keep: z.boolean().optional() });
export function sessionIn(request: Request): Session | null {
  const raw = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`).exec(request.headers.get("cookie") ?? "")?.[1];
  if (!raw) return null;
  try { return Kept.parse(JSON.parse(Buffer.from(raw, "base64url").toString("utf8"))); } catch { return null; }
}
/** Who the session says it is. It decides nothing: only what is written on the screen. */
export function personOf(session: Session): Person | null {
  try { const { sub, email, user_metadata: more } = JSON.parse(Buffer.from(session.access.split(".")[1]!, "base64url").toString("utf8")); return typeof sub === "string" ? { id: sub, email: typeof email === "string" ? email : "", handle: isHandle(more?.handle) ? more.handle : "" } : null; } catch { return null; }
}
/** The session that holds now, renewed if it was about to end. Null when it no longer holds and one has to sign in again. */
export async function renewed(request: Request): Promise<{ session: Session; cookie?: string } | null> {
  const session = sessionIn(request);
  if (!session) return null;
  if (session.until > Date.now() + 60_000) return { session };
  try {
    const next = sessionOf(await ask("/auth/v1/token?grant_type=refresh_token", { refresh_token: session.refresh }));
    if (!next) return null;
    const kept = { ...next, keep: session.keep };
    return { session: kept, cookie: cookieOf(kept) };
  } catch (error) {
    if (error instanceof Refused && error.status >= 400 && error.status < 500 && error.status !== 429) return null;
    throw error;
  }
}

// --- Accounts
export const signIn = async (email: string, password: string) => sessionOf(await ask("/auth/v1/token?grant_type=password", { email, password }));
/** A session at once if the e-mail does not have to be confirmed; null if it does. */
export const signUp = async (email: string, password: string, handle: string) => sessionOf(await ask("/auth/v1/signup", { email, password, data: { handle } }));
export const handleFree = (handle: string, email: string) => call<boolean>("handle_free", { p_handle: handle, p_email: email });
/** Null unless the password is right too. */
export const emailFor = (handle: string, password: string) => call<string | null>("email_for", { p_handle: handle, p_password: password });
export const askNewPassword = (email: string) => ask("/auth/v1/recover", { email });
export const openLink = async (kind: "signup" | "recovery" | "invite", token: string) => sessionOf(await ask("/auth/v1/verify", { type: kind, token_hash: token }));
export const setPassword = (session: Session, password: string) => ask("/auth/v1/user", { password }, session.access, "PUT");
/** `others`: every session but this one, as after changing the password. */
export const signOut = (session: Session, scope: "local" | "others") => ask(`/auth/v1/logout?scope=${scope}`, undefined, session.access);
export const call = <T = unknown>(name: string, args: object, session?: Session) => ask(`/rest/v1/rpc/${name}`, args, session?.access) as Promise<T>;

const print = (text: string) => createHash("sha256").update(`${process.env.SUPABASE_KEY}:${text}`).digest("base64url");
/** What a link just opened allows, for a quarter of an hour: choosing a password without the old one. Signed, so a page cannot make it up. */
const LINK = "nexto-enlace", LINK_FOR = 900_000;
const mark = (who: string, until: string) => createHmac("sha256", `enlace:${process.env.SUPABASE_KEY}`).update(`${who}:${until}`).digest("base64url");
export function linkCookie(who: string | null): string {
  const until = String(Date.now() + LINK_FOR);
  return `${LINK}=${who ? `${until}.${mark(who, until)}` : ""}; Path=/api/cuenta; Max-Age=${who ? LINK_FOR / 1000 : 0}; HttpOnly; SameSite=Strict${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}
export function cameByLink(request: Request, who: string): boolean {
  const [, until, seal] = new RegExp(`(?:^|;\\s*)${LINK}=(\\d{1,16})\\.([\\w-]{43})(?:;|$)`).exec(request.headers.get("cookie") ?? "") ?? [];
  return !!until && !!seal && Number(until) > Date.now() && timingSafeEqual(Buffer.from(seal), Buffer.from(mark(who, until)));
}
/** Attempts are counted in the database, between all the servers, by fingerprints that say nothing. */
export function mayTry(request: Request, email: string): Promise<boolean> {
  const from = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "", who = email.toLowerCase();
  return call<boolean>("may_try", { p_near: print(`${who}|${from}`), p_far: print(who) });
}
