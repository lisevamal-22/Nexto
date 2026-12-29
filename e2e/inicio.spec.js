import { test } from "@playwright/test";
import { at, btn, check, db, energy, go, me, open, over, PHONE, prefs, settled, small } from "./helpers";

const h2 = (p) => p.locator(".move h2").innerText();
async function a(b) {
  const [c, p, errs] = await open(b);
  await p.goto("/");
  await p.waitForSelector(".move h2");
  const m = await h2(p);
  await energy(p, "Baja");
  check("energía cambia", m !== (await h2(p)));
  await btn(p, "Más").click();
  await btn(p, "Ver más opciones").click();
  check("hasta 3 opciones", (await p.locator(".move-others li").count()) <= 3);
  await btn(p, "Empezar").click();
  await p.waitForURL("**/empezar/**");
  await btn(p, "Poner temporizador").click();
  await settled(p);
  await btn(p, "Hecho").click();
  await p.waitForSelector(".focus-celebrate");
  await btn(p, "Deshacer").click();
  await settled(p);
  check("deshacer un paso", await btn(p, "Hecho").isVisible());
  await btn(p, "Hecho").click();
  if (await btn(p, "Continuar").count()) {
    await btn(p, "Continuar").click();
    await btn(p, "Con esto me vale por hoy").click();
    check("eso cuenta", await p.getByText("Eso cuenta.").isVisible());
  }
  await btn(p, "Volver a Inicio").click();
  await p.waitForSelector(".move");
  check("avance en Inicio", /Un rato|Terminada/.test(await p.locator(".day").innerText()));
  await p.locator("textarea").fill("no quiero seguir viviendo");
  await p.keyboard.press("Enter");
  await p.waitForURL("**/desbloquear");
  check("024 y 112", (await p.locator('a[href="tel:024"]').isVisible()) && (await p.locator('a[href="tel:112"]').isVisible()));
  await p.locator("textarea").fill("Me preocupa no llegar a fin de mes");
  await p.keyboard.press("Enter");
  await p.waitForSelector(".item");
  await settled(p);
  await p.locator(".item select").first().selectOption("task");
  await settled(p);
  check("reclasifica", (await p.locator(".item-task").count()) === 1);
  for (const r of ["tareas", "calendario", "habitos", "analisis", "ajolote", "configuracion"]) {
    await p.goto("/" + r);
    await p.waitForSelector("h1");
  }
  await p.goto("/");
  await btn(p, "Borrar ejemplos").click();
  await settled(p);
  await p.reload();
  await p.waitForSelector(".move");
  check("ejemplos no vuelven", (await p.locator(".example-note").count()) === 0);
  await p.emulateMedia({ reducedMotion: "reduce" });
  check("movimiento reducido", await p.evaluate(() => getComputedStyle(document.querySelector(".ax-gills-l")).animationName === "none"));
  check("sin errores", !errs.length, errs.join());
}
async function m(b) {
  const [c, p] = await open(b, { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: "es-ES" });
  for (const r of ["", "desbloquear", "tareas", "configuracion/tiempo", "rescate", "empezar/ejemplo-presentacion"]) {
    await p.goto("/" + r);
    await p.waitForSelector("h1");
    await settled(p);
    check("360 /" + r, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await p.goto("/");
  await p.getByRole("link", { name: "Configuración" }).last().tap();
  await p.waitForURL("**/configuracion");
  check("menú móvil", true);
}

/** Asked once a day, and never on the page again. */
async function asks(b) {
  const [c, p, errs] = await open(b, { ...PHONE, asked: true }), card = p.locator(".energy-card"), said = async () => (await db(p, "events")).filter((event) => event.type === "energy" && !event.example);
  await go(p, "/", ".energy-card h2");
  check("tres escenas del ajolote", (await card.locator("li .axolotl").count()) === 3 && (await card.locator(".ax-asleep").count()) === 1);
  await over(p, "la energía del día"); await small(p, "la energía del día");
  check("cabe sin mover nada", await card.evaluate((item) => item.scrollHeight <= item.clientHeight + 1));
  await card.getByRole("button", { name: "Media" }).tap(); await settled(p);
  check("un toque y se va", (await card.count()) === 0 && (await said()).length === 1 && (await said())[0].energy === "medium");
  check("en Inicio ya no sale", (await p.locator("main .energy").count()) === 0 && !/tu energía/i.test(await p.locator("main").innerText()));
  await go(p, "/", ".move h2"); check("hoy no vuelve a preguntar", (await card.count()) === 0);
  await energy(p, "Baja"); check("se cambia desde Más", (await me(p)).energy === "low" && (await said()).length === 2);
  await p.clock.setSystemTime(at("2026-12-25T09:00:00+01:00")); await go(p, "/", ".energy-card h2"); check("mañana sí, y sin cambiarla sola", (await me(p)).energy === "low");
  await btn(p, "Ahora no").tap(); await settled(p); check("se puede dejar", (await card.count()) === 0 && (await said()).length === 2);
  await go(p, "/", ".move h2"); check("y no insiste", (await card.count()) === 0);
  await p.clock.setSystemTime(at("2026-12-26T09:00:00+01:00")); await go(p, "/", ".energy-card h2"); await p.keyboard.press("Escape"); await settled(p); check("Escape la cierra", (await card.count()) === 0);
  await prefs(p, { petHome: false }); await p.clock.setSystemTime(at("2026-12-27T09:00:00+01:00")); await go(p, "/", ".energy-card h2");
  check("sin ajolote en Inicio, solo las palabras", (await card.locator(".axolotl").count()) === 0 && (await card.locator("li button").count()) === 3);
  check("sin errores", !errs.length, errs.join());
  await c.close();
}
/** On a phone the first line is shared with the bell. */
async function heads(b) {
  for (const width of [360, 390]) {
    const [c, p] = await open(b, { ...PHONE, viewport: { width, height: 780 } });
    const middle = (selector) => p.locator(selector).first().evaluate((item) => { const range = document.createRange(); range.selectNodeContents(item); const box = range.getBoundingClientRect(); return { y: box.top + box.height / 2, right: box.right, lines: new Set([...range.getClientRects()].map((part) => Math.round(part.top))).size }; });
    await go(p, "/", ".move h2");
    check(`${width}: junto al ajolote no hay enlaces`, (await p.locator(".home .stage a", { hasText: /cuarto|nivel/i }).count()) === 0);
    check(`${width}: Inicio no saluda, solo dice el día`, !/buen[oa]s (días|tardes|noches)/i.test(await p.locator("main").innerText()));
    for (const path of ["/", "/tareas", "/desbloquear", "/habitos", "/calendario", "/calendario?vista=semana", "/calendario?vista=mes", "/analisis", "/ajolote", "/avisos", "/configuracion"]) {
      await go(p, path); const title = await middle("main h1"), bell = await p.locator(".topbar .bell").evaluate((item) => { const box = item.getBoundingClientRect(); return { y: box.top + box.height / 2, left: box.left }; });
      check(`${width}: ${path} a la altura de la campana`, Math.abs(title.y - bell.y) < 5 && title.right <= bell.left && title.lines === 1, JSON.stringify([title, bell])); await over(p, path);
    }
    await p.locator(".topbar .bell").tap(); await p.waitForURL("**/avisos"); await c.close();
  }
}

test.describe("Inicio", () => {
  test("la energía se pregunta al entrar, una vez al día", ({ browser }) => asks(browser));
  test("en el móvil, cada título en el renglón de la campana", ({ browser }) => heads(browser));
  test("lo de siempre: energía, empezar, deshacer y ayuda urgente", ({ browser }) => a(browser));
  test("a 360 px nada se sale y el menú funciona", ({ browser }) => m(browser));
});
