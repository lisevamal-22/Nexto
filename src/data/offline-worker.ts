/**
 * What the browser runs apart to open Nexto without connection. It keeps only the app: pages, code, styles and letters.
 * The images of the axolotl and its home are kept as they are seen, apart, because they do not change with each version of the app.
 * Never what the AI answers nor the user's data, which already lives in the browser.
 *
 * With connection the page always comes from the server, so nobody stays in an old version.
 */
const SECTIONS = ["/", "/desbloquear", "/tareas", "/calendario", "/habitos", "/analisis", "/analisis/informe", "/ajolote", "/avisos", "/rescate", "/repaso", "/configuracion", "/cuenta", "/privacidad", ...["sobre-ti", "tiempo", "asistente", "habitos", "avisos", "ajolote", "apariencia", "datos"].map((slug) => `/configuracion/${slug}`)];
/** Pages of one thing. They are all alike but for its id, so one of each kind is kept as a mould. */
const MOULD = "molde-nexto";
const KINDS = ["/tareas/proyecto/", "/habitos/rutina/", "/empezar/rutina/", "/empezar/habito/", "/empezar/", "/tareas/", "/habitos/"];

export const OFFLINE_WORKER = (build: string, art: string) => `const NAME = "nexto-${build}", ART = "nexto-arte-${art}", MOULD = "${MOULD}";
const SECTIONS = ${JSON.stringify(SECTIONS)}, KINDS = ${JSON.stringify(KINDS)};
const keep = async (cache, path) => {
  const reply = await fetch(path, { cache: "no-store" });
  if (!reply.ok) throw new Error(path);
  await cache.put(path, reply.clone());
  return reply.text();
};
const partsOf = (text) => [...new Set(text.match(/\\/_next\\/static\\/[^"'\\\\\\s)?]+/g) ?? [])];
self.addEventListener("install", (event) => event.waitUntil((async () => {
  // All or nothing: a half copy would open some pages and not others.
  const cache = await caches.open(NAME), parts = new Set();
  for (const text of await Promise.all([...SECTIONS, ...KINDS.map((kind) => kind + MOULD)].map((path) => keep(cache, path)))) for (const part of partsOf(text)) parts.add(part);
  const inside = new Set();
  await Promise.all([...parts].map(async (part) => {
    const text = await keep(cache, part);
    if (part.endsWith(".css")) for (const [, name] of text.matchAll(/url\\(["']?([^"')]+)/g)) if (!name.startsWith("data:")) inside.add(new URL(name, location.origin + part).pathname);
    if (part.endsWith(".js")) for (const [name] of text.matchAll(/static\\/chunks\\/[\\w.~-]+\\.(?:js|css)/g)) if (!parts.has("/_next/" + name)) inside.add("/_next/" + name);
  }));
  await Promise.all([...inside].map((part) => keep(cache, part).catch(() => {})));
  await self.skipWaiting();
})()));
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("nexto-") && name !== NAME && name !== ART) await caches.delete(name);
  await self.clients.claim();
})()));
const kept = async (path) => {
  const cache = await caches.open(NAME), whole = await cache.match(path);
  if (whole) return whole;
  const kind = KINDS.find((item) => path.startsWith(item) && path.length > item.length), mould = kind && await cache.match(kind + MOULD);
  if (!mould) return cache.match("/");
  const id = decodeURIComponent(path.slice(kind.length));
  // The id comes from the address: only what the app itself uses in its ids goes into the page.
  if (!/^[\\w@:.-]+$/.test(id)) return cache.match("/");
  return new Response((await mould.text()).replaceAll(MOULD, id), { status: 200, headers: mould.headers });
};
// What was already on screen before this began.
self.addEventListener("message", (event) => { if (Array.isArray(event.data?.seen)) event.waitUntil((async () => { const cache = await caches.open(ART); await Promise.all(event.data.seen.filter((url) => new URL(url).origin === location.origin && new URL(url).pathname.startsWith("/art/")).map(async (url) => (await cache.match(url)) ?? cache.add(url).catch(() => {}))); })()); });
self.addEventListener("fetch", (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") event.respondWith(fetch(request).catch(async () => (await kept(url.pathname)) ?? Response.error()));
  else if (url.pathname.startsWith("/art/")) event.respondWith((async () => {
    const cache = await caches.open(ART), had = await cache.match(request.url);
    if (had) return had;
    const reply = await fetch(request);
    if (reply.ok) await cache.put(request.url, reply.clone());
    return reply;
  })());
  // Its name changes when its content does, so what is kept is always right.
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith((async () => (await (await caches.open(NAME)).match(url.pathname)) ?? fetch(request))());
});
`;
