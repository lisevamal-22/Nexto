import { test } from "@playwright/test";
import { add, box, btn, check, clean, go, habit, NOW, open, PHONE, prefs, settled, task } from "./helpers";

/* What the axolotl does with each thing that happens. Nothing it does depends on how much is left or how long it has been. */
const pose = (page, name, of = ".axolotl") => page.waitForFunction(([of, name]) => { const all = document.querySelectorAll(`${of} .ax-pose`); return all.length === 1 && all[0].dataset.pose === name; }, [of, name], { timeout: 7000 }).then(() => true, () => false);

test("cada cosa que pasa tiene su gesto, y ninguno es triste", async ({ browser }) => {
  const [context, page, errors] = await open(browser);
  await clean(page); await prefs(page, { setup: "done", noticesTold: true });
  await go(page, "/", ".move h2"); check("sin nada que hacer, curioso", await pose(page, "curious", ".pet"));
  await go(page, "/tareas"); await add(page, "Ordenar el trastero"); const one = await task(page, /trastero/);
  await go(page, "/", ".move h2"); check("en reposo, tranquilo", await pose(page, "calm", ".pet"));
  await box(page).fill("Una cosa"); check("al escribir, atiende", await pose(page, "curious", ".pet")); await box(page).fill("");
  await go(page, `/empezar/${one.id}`); check("al empezar, concentrado", await pose(page, "focused"));
  await btn(page, "Hecho").click(); await settled(page); check("un paso, contento", (await pose(page, "happy")) || (await pose(page, "celebrating")));
  await go(page, `/empezar/${one.id}`); await btn(page, "Con esto me vale por hoy").click().catch(() => {}); check("a medias, acompaña", await pose(page, "with_you"));
  await go(page, "/tareas"); await add(page, "Fregar"); await go(page, `/empezar/${(await task(page, /Fregar/)).id}`); await btn(page, "Hecho").click(); await settled(page); const over = btn(page, "Dar la tarea por terminada").first(); if (await over.count()) await over.click(); check("terminada, celebra", await pose(page, "celebrating"));
  await go(page, "/rescate"); check("en el rescate, acompaña", await pose(page, "with_you"));
  await go(page, "/habitos"); await habit(page, "Estirar todos los días"); await btn(page, "Hecho: Estirar").first().click(); await page.getByRole("link", { name: "Ajolote", exact: true }).first().click(); check("el primer hábito es un logro: lo celebra en su cuarto", await pose(page, "celebrating", ".room"));
  await page.clock.setSystemTime(new Date(NOW.replace("T11:20", "T23:40"))); await go(page, "/ajolote", ".room"); check("de noche duerme en su cama", await pose(page, "asleep", ".room"));
  check("sin errores", !errors.length, errors.join("\n")); await context.close();
});

test("lo que se pone en su cuarto se queda, aunque pasen dos meses", async ({ browser }) => {
  const [context, page] = await open(browser, PHONE);
  await clean(page); await prefs(page, { setup: "done", noticesTold: true, points: false }); await go(page, "/ajolote", ".room");
  const label = () => page.locator(".room").getAttribute("aria-label"), choose = async (place, item) => { await page.locator(".places label", { hasText: place }).click(); await page.locator(".shelf-item", { hasText: item }).click(); await settled(page); };
  await btn(page, "Decorar").click(); await choose("Pared", "Pared con vistas al lago"); await choose("Cojín", "Cojín de gota"); await choose("Luz", "Guirnalda"); await choose("Planta", "Nada");
  const before = await label(); check("se ve puesto", /lago/.test(before) && /cojín de gota/.test(before) && /guirnalda/.test(before) && !/helecho/.test(before), before);
  await page.clock.setSystemTime(new Date("2027-02-24T11:20:00+01:00")); await go(page, "/"); await go(page, "/ajolote", ".room"); check("igual dos meses después", (await label()) === before, `${before}\n${await label()}`);
  await context.close();
});
