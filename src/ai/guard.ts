import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * The lock of the only door to the outside. It is for one's own use: whoever knows the code can use the AI.
 * It is not an account and does not tell people apart.
 */
type Env = Record<string, string | undefined>;
export type Door = "demo" | "locked" | "open";
export const COOKIE = "nexto-ia", MAX_BYTES = 64_000, MIN_CODE = 12;
const DAYS = 30, WINDOW = 15 * 60_000, TRIES = 10;

const production = (env: Env) => env.NODE_ENV === "production";
const hasKey = (env: Env) => !!(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
/** Why the AI stays off although there is a key. It goes to the server log, for whoever set it up. */
export function setupProblem(env: Env): string | null {
  if (!hasKey(env) || !production(env)) return null;
  if (!env.ACCESS_CODE) return "La IA está apagada: hay una clave pero falta ACCESS_CODE. Sin él, cualquiera podría gastarla. Mira DEPLOY.md.";
  if (env.ACCESS_CODE.length < MIN_CODE) return `La IA está apagada: ACCESS_CODE debe tener al menos ${MIN_CODE} caracteres. Mira DEPLOY.md.`;
  return null;
}
const digest = (text: string) => createHash("sha256").update(text).digest();
/** Takes the same time whether the first letter is wrong or the last one. */
const equal = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));
const sign = (until: string, code: string) => createHmac("sha256", digest(`nexto:${code}`)).update(until).digest("base64url");
export function passFor(env: Env, now: number): string { const until = String(now + DAYS * 864e5); return `${until}.${sign(until, env.ACCESS_CODE!)}`; }
export function isPass(pass: string | undefined, env: Env, now: number): boolean {
  const [until, mark, more] = (pass ?? "").split(".");
  return !!until && !!mark && more === undefined && /^\d{1,16}$/.test(until) && Number(until) > now && equal(mark, sign(until, env.ACCESS_CODE!));
}
export function doorOf(pass: string | undefined, env: Env, now: number): Door {
  if (!hasKey(env) || setupProblem(env)) return "demo";
  return !env.ACCESS_CODE || isPass(pass, env, now) ? "open" : "locked";
}
export const isCode = (code: string, env: Env) => !!env.ACCESS_CODE && equal(code, env.ACCESS_CODE);
export const cookieFor = (value: string, env: Env, seconds = DAYS * 86_400) => `${COOKIE}=${value}; Path=/api/assistant; Max-Age=${seconds}; HttpOnly; SameSite=Strict${production(env) ? "; Secure" : ""}`;
export const passIn = (request: Request) => new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]*)`).exec(request.headers.get("cookie") ?? "")?.[1];

/** Only a page of this same site, and only JSON. */
export function isOwn(request: Request): boolean {
  const origin = request.headers.get("origin"), host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try { return !!origin && !!host && new URL(origin).host === host && (request.headers.get("sec-fetch-site") ?? "same-origin") === "same-origin"; } catch { return false; }
}
export const isJson = (request: Request) => /^application\/json(;|$)/i.test(request.headers.get("content-type") ?? "");
/** Reads the body and stops as soon as it goes too far, whatever size it said it had. */
export async function readBody(request: Request, limit = MAX_BYTES): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  if (Number(request.headers.get("content-length") ?? 0) > limit) return { ok: false, status: 413 };
  const reader = request.body?.getReader(), parts: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); return { ok: false, status: 413 }; }
    parts.push(value);
  }
  try { return { ok: true, value: JSON.parse(Buffer.concat(parts).toString("utf8")) }; } catch { return { ok: false, status: 400 }; }
}

/** Counted in memory: it starts again with the server, and each server counts on its own. With accounts, each person's day is counted in the database. The real ceiling is the provider's. */
export function createLimits() {
  let minute: number[] = [], day = { of: "", used: 0 }, tries: number[] = [];
  const number = (value: string | undefined, usual: number) => { const asked = Number(value); return value && Number.isInteger(asked) && asked > 0 ? asked : usual; };
  return {
    /** Null when it may go on. */
    use(env: Env, now: number): "minute" | "day" | null {
      const today = new Date(now).toISOString().slice(0, 10);
      if (day.of !== today) day = { of: today, used: 0 };
      minute = minute.filter((at) => at > now - 60_000);
      if (day.used >= number(env.AI_PER_DAY, 200)) return "day";
      if (minute.length >= number(env.AI_PER_MINUTE, 10)) return "minute";
      minute.push(now); day.used++;
      return null;
    },
    /** Shared by everybody: who asks can be faked, so telling them apart would only seem safer. */
    mayTry(now: number) { tries = tries.filter((at) => at > now - WINDOW); return tries.length < TRIES; },
    missed(now: number) { tries.push(now); },
  };
}
const shared = globalThis as typeof globalThis & { nextoLimits?: ReturnType<typeof createLimits> };
/** One for all the routes of this server. */
export const limits = (shared.nextoLimits ??= createLimits());
