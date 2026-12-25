import { test } from "@playwright/test";
import { btn, check, open, settled } from "./helpers";

const h2 = (p) => p.locator(".move h2").innerText();
async function a(b) {
  const [c, p, errs] = await open(b);
  await p.goto("/");
  await p.waitForSelector(".move h2");
  const m = await h2(p);
  await p.getByRole("radio", { name: "Baja" }).check();
  await settled(p);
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

test.describe("Inicio", () => {
  test("lo de siempre: energía, empezar, deshacer y ayuda urgente", ({ browser }) => a(browser));
  test("a 360 px nada se sale y el menú funciona", ({ browser }) => m(browser));
});
