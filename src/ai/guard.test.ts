import { afterEach, beforeEach, expect, it, vi } from "vitest";

const CODE = "un-codigo-largo-7", asked: unknown[] = [];
vi.mock("./claude", () => ({ createClaudeProvider: () => ({ smaller: async (input: unknown) => { asked.push(input); if (JSON.stringify(input).includes("FALLA")) throw new Error("SECRETO de la persona"); return { title: "Abrir", minutes: 1 }; } }) }));
const BODY = { action: "smaller", task: "Llamar al banco", step: "Buscar el número", minutes: 5 };
const post = (over: Record<string, string> = {}, body: unknown = BODY) => new Request("http://nexto.test/api/assistant", { method: "POST", headers: { host: "nexto.test", origin: "http://nexto.test", "content-type": "application/json", ...over }, body: typeof body === "string" ? body : JSON.stringify(body) });
async function server(env: Record<string, string>) {
  vi.resetModules(); delete (globalThis as { nextoLimits?: unknown }).nextoLimits;
  for (const [key, value] of Object.entries({ NODE_ENV: "production", ANTHROPIC_API_KEY: "falsa", ANTHROPIC_AUTH_TOKEN: "", ACCESS_CODE: "", AI_PER_MINUTE: "", AI_PER_DAY: "", ...env })) vi.stubEnv(key, value);
  const main = await import("@/app/api/assistant/route"), access = await import("@/app/api/assistant/access/route");
  const enter = async (code: string) => { const reply = await access.POST(post({}, { code })); return { status: reply.status, set: reply.headers.get("set-cookie") ?? "" }; };
  return { ...main, access, enter, mode: async (cookie = "") => (await main.GET(new Request("http://nexto.test/api/assistant", { headers: { cookie } })).json()).mode, pass: async () => (await enter(CODE)).set.split(";")[0]! };
}
const said: string[] = [];
beforeEach(() => { asked.length = 0; said.length = 0; for (const name of ["warn", "error", "log"] as const) vi.spyOn(console, name).mockImplementation((...all) => void said.push(all.join(" "))); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

it("en producción, con clave y sin código, la IA no se enciende y el registro dice por qué", async () => {
  const one = await server({});
  expect(await one.mode()).toBe("demo");
  expect((await one.POST(post())).status).toBe(503);
  expect(said.join()).toMatch(/falta ACCESS_CODE/);
  expect(await (await server({ ACCESS_CODE: "corto" })).mode()).toBe("demo");
  expect(asked).toEqual([]);
});
it("en desarrollo, sin código, funciona", async () => { const one = await server({ NODE_ENV: "development" }); expect(await one.mode()).toBe("ai"); expect((await one.POST(post())).status).toBe(200); });
it("con código: cerrada hasta escribirlo, y la cookie es segura, está firmada y caduca", async () => {
  const one = await server({ ACCESS_CODE: CODE });
  expect(await one.mode()).toBe("locked");
  expect((await one.POST(post())).status).toBe(401);
  expect((await one.enter("otro-codigo-largo")).set).toBe("");
  const { set } = await one.enter(CODE), cookie = set.split(";")[0]!;
  expect(set).toMatch(/HttpOnly/); expect(set).toMatch(/Secure/); expect(set).toMatch(/SameSite=Strict/); expect(set).toMatch(/Max-Age=2592000/); expect(set).not.toContain(CODE);
  expect(await one.mode(cookie)).toBe("ai");
  expect((await one.POST(post({ cookie }))).status).toBe(200);
  const [until, mark] = cookie.split("=")[1]!.split(".");
  for (const fake of [`${Number(until) + 1}.${mark}`, `${until}.${mark}x`, `${until}`, "", "a.b.c", `${until}.`]) expect(await one.mode(`nexto-ia=${fake}`), fake).toBe("locked");
  vi.useFakeTimers({ now: Date.now() + 31 * 864e5 });
  expect(await one.mode(cookie)).toBe("locked");
  vi.useRealTimers();
  expect(await (await server({ ACCESS_CODE: "un-codigo-distinto" })).mode(cookie)).toBe("locked");
  expect(one.access.DELETE(post()).headers.get("set-cookie")).toMatch(/Max-Age=0/);
});
it("probar códigos tiene un límite, y no echa a quien ya estaba dentro", async () => {
  const one = await server({ ACCESS_CODE: CODE }), cookie = await one.pass();
  for (let i = 0; i < 10; i++) expect((await one.enter(`intento-numero-${i}`)).status).toBe(401);
  expect((await one.enter(CODE)).status).toBe(429);
  expect((await one.POST(post({ cookie }))).status).toBe(200);
});
it("límites por minuto y por día", async () => {
  const one = await server({ ACCESS_CODE: CODE, AI_PER_MINUTE: "2", AI_PER_DAY: "3" }), cookie = await one.pass(), go = async () => { const reply = await one.POST(post({ cookie })); return [reply.status, (await reply.json()).error]; };
  expect((await go())[0]).toBe(200); expect((await go())[0]).toBe(200);
  expect(await go()).toEqual([429, "minute"]);
  vi.useFakeTimers({ now: Date.now() + 61_000 });
  expect((await go())[0]).toBe(200);
  expect(await go()).toEqual([429, "day"]);
  expect(asked).toHaveLength(3);
});
it("solo desde la propia página, solo JSON y sin pasarse de tamaño", async () => {
  const one = await server({ ACCESS_CODE: CODE }), cookie = await one.pass(), status = async (over: Record<string, string>, body?: unknown) => (await one.POST(post({ cookie, ...over }, body))).status;
  expect(await status({ origin: "http://otra.test" })).toBe(403);
  expect(await status({ origin: "null" })).toBe(403);
  expect(await status({ "sec-fetch-site": "cross-site" })).toBe(403);
  const bare = post({ cookie }); bare.headers.delete("origin"); expect((await one.POST(bare)).status).toBe(403);
  expect(await status({ "content-type": "text/plain" })).toBe(415);
  expect(await status({}, { ...BODY, task: "a".repeat(70_000) })).toBe(413);
  expect(await status({}, "{no es json")).toBe(400);
  expect(await status({}, { ...BODY, minutes: "muchos" })).toBe(400);
  expect(asked).toEqual([]);
});
it("si falla, ni la respuesta ni el registro repiten lo escrito", async () => {
  const one = await server({ ACCESS_CODE: CODE }), reply = await one.POST(post({ cookie: await one.pass() }, { ...BODY, task: "FALLA mi diagnóstico" }));
  expect(reply.status).toBe(502);
  expect(await reply.text() + said.join()).not.toMatch(/diagnóstico|SECRETO|banco/);
  expect(said.join()).toContain("assistant failed");
});
