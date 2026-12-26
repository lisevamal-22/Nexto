import { test } from "@playwright/test";
import { AI, btn, calm, check, CODE, db, DEMO, go, last, open, put, settled, talk, text } from "./helpers";
import { full, PAGES } from "./life";

const NASTY = `<img src=x onerror="window.dentro=1"><script>window.dentro=1</script>`;
test.describe("Seguridad", () => {
  test("cabeceras, y ninguna pantalla se salta la política de contenido", async ({ browser }) => {
    const [context, page, errors] = await open(browser);
    const reply = await page.goto("/"), headers = reply.headers(), policy = headers["content-security-policy"] ?? "";
    check("política estricta", /default-src 'none'/.test(policy) && /script-src 'self' 'nonce-/.test(policy) && !/script-src[^;]*unsafe/.test(policy) && /frame-ancestors 'none'/.test(policy), policy);
    for (const [name, value] of [["x-content-type-options", "nosniff"], ["x-frame-options", "DENY"], ["referrer-policy", "no-referrer"], ["x-robots-tag", "noindex, nofollow"]]) check(name, headers[name] === value, headers[name]);
    check("no dice con qué está hecha", !headers["x-powered-by"]);
    check("la palabra cambia en cada visita", policy !== (await page.request.get("/")).headers()["content-security-policy"]);
    await calm(page); await full(page);
    for (const path of PAGES) await go(page, path);
    check("sin avisos del navegador", !errors.length, errors.join("\n"));
    await context.close();
  });
  test("lo que se escribe es siempre texto", async ({ browser }) => {
    const [context, page] = await open(browser);
    await calm(page); await full(page);
    const change = async (store) => { const records = await db(page, store); await put(page, { [store]: records.slice(0, 5).map((record) => ({ ...record, ...("title" in record ? { title: NASTY } : { name: NASTY }), description: NASTY, notes: NASTY })) }); };
    for (const store of ["tasks", "projects", "habits", "routines"]) await change(store);
    await go(page, "/desbloquear", "textarea[id^=soltar]"); await talk(page, NASTY);
    for (const path of PAGES) { await go(page, path); check(path, !(await page.evaluate(() => window.dentro)) && !(await page.locator('main img[src="x"]').count())); }
    await context.close();
  });
  test("el código de la IA: sin él, demo; con él, IA; y se puede cerrar", async ({ browser }) => {
    const [context, page] = await open(browser, { baseURL: AI, locked: true }), sent = [];
    page.on("request", (request) => { if (request.url().endsWith("/api/assistant") && request.method() === "POST") sent.push(request); });
    await calm(page);
    await go(page, "/desbloquear", "textarea[id^=soltar]");
    check("lo dice", /modo demo/i.test(await text(page)));
    await talk(page, "Llamar al banco");
    check("no sale nada", !sent.length);
    await page.getByRole("link", { name: "Escribir el código de la IA" }).click();
    await page.locator("#codigo-ia").fill("otra-cosa-distinta");
    await btn(page, "Abrir la IA").click();
    await page.getByRole("alert").filter({ hasText: "Ese código no es" }).waitFor();
    await page.locator("#codigo-ia").fill(CODE);
    await btn(page, "Abrir la IA").click();
    await btn(page, "Cerrarla aquí").waitFor();
    const [cookie] = await context.cookies();
    check("cookie cerrada con llave", cookie.httpOnly && cookie.secure && cookie.sameSite === "Strict" && !cookie.value.includes(CODE) && !(await page.evaluate(() => document.cookie)), JSON.stringify(cookie));
    check("el código no se queda en el navegador", !(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).includes(CODE) && !JSON.stringify(await db(page, "preferences")).includes(CODE));
    await go(page, "/desbloquear", "textarea[id^=soltar]");
    await talk(page, "Tengo que pagar la luz");
    check("ahora contesta la IA", sent.length === 1 && /Vamos por partes/.test(await last(page).innerText()));
    // The permission ends halfway: the text stays.
    await context.clearCookies();
    await page.locator("textarea[id^=soltar]").fill("Y pedir cita"); await btn(page, "Ordenar").click();
    await page.getByRole("alert").filter({ hasText: /volver a escribir el código/ }).waitFor();
    check("el texto sigue", (await page.locator("textarea[id^=soltar]").inputValue()) === "Y pedir cita");
    await settled(page);
    await context.close();
  });
  test("desde fuera de la página no se puede usar la IA", async ({ request }) => {
    const body = { action: "decompose", task: "x" };
    check("otro sitio", (await request.post(`${AI}/api/assistant`, { headers: { origin: "https://otro.example" }, data: body })).status() === 403);
    check("sin permiso", (await request.post(`${AI}/api/assistant`, { headers: { origin: AI }, data: body })).status() === 401);
    check("en demo", (await request.post(`${DEMO}/api/assistant`, { headers: { origin: DEMO }, data: body })).status() === 503);
  });
});
