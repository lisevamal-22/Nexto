import { test } from "@playwright/test";
import { btn, box, calm, check, db, go, habit, open, PHONE, settled, task } from "./helpers";

/**
 * How many touches the most common things take on a phone, starting at Inicio. Writing does not count; opening, choosing and confirming do.
 * The limits are the promise: raising one is a decision about the product, not a way to make the test pass.
 */
const LIMITS = { "empezar lo propuesto": 1, "pedir otra cosa": 1, "hacerlo más pequeño": 1, "decir que hay poca energía": 1, "soltar varias cosas y guardarlas": 2, "un solo paso en un mal día": 2, "apuntar una tarea": 2, "terminar una tarea": 2, "marcar un hábito": 2, "dejar algo para mañana": 2, "ver el calendario": 2, "deshacer lo último": 1 };

test("fricción: lo de cada día cuesta pocos toques, sobre todo con poca energía", async ({ browser }) => {
  const [context, page, errors] = await open(browser, PHONE), spent = {};
  await page.addInitScript(() => addEventListener("click", (event) => { if (event.isTrusted) sessionStorage.setItem("toques", Number(sessionStorage.getItem("toques") ?? 0) + 1); }, true));
  await calm(page);
  await go(page, "/habitos"); await habit(page, "Leer cada día");
  for (const title of ["Regar las plantas", "Ordenar los papeles", "Escribir a Marta"]) { await go(page, "/tareas"); await page.getByLabel("Tarea nueva", { exact: true }).fill(`${title} hoy`); await page.keyboard.press("Enter"); await settled(page); }
  const nav = (name) => page.getByRole("navigation", { name: "Secciones principales" }).getByRole("link", { name });
  /** From Inicio every time, so nothing leans on where the last one ended. */
  const does = async (name, act, proof) => {
    await go(page, "/", ".move h2");
    await page.evaluate(() => sessionStorage.setItem("toques", 0));
    await act(); await settled(page);
    spent[name] = await page.evaluate(() => Number(sessionStorage.getItem("toques")));
    check(`${name}: sale bien`, await proof(), page.url());
    check(`${name}: ${LIMITS[name]} como mucho`, spent[name] <= LIMITS[name], spent[name]);
  };
  const title = () => page.locator(".move h2").innerText(), energy = async () => (await db(page, "events")).filter((event) => event.type === "energy").at(-1)?.energy;
  let before = await title();
  await does("pedir otra cosa", () => btn(page, "Otra sugerencia").tap(), async () => (await title()) !== before);
  await does("hacerlo más pequeño", async () => { before = await title(); await btn(page, "Hazlo más pequeño").tap(); }, async () => (await title()) !== before);
  await does("empezar lo propuesto", () => btn(page, "Empezar").tap(), async () => /\/empezar\//.test(page.url()));
  await does("soltar varias cosas y guardarlas", async () => { await box(page).fill("Tengo que comprar pan, llamar al banco y pedir cita en el dentista"); await btn(page, "Ordenar").tap(); await page.getByRole("button", { name: /^Guardar/ }).first().tap(); }, async () => !!(await task(page, /banco/)) && !!(await task(page, /dentista/)));
  await does("apuntar una tarea", async () => { await nav("Tareas").tap(); await page.getByLabel("Tarea nueva", { exact: true }).fill("Bajar la basura"); await btn(page, "Añadir").tap(); }, async () => !!(await task(page, /basura/)));
  await does("terminar una tarea", async () => { await nav("Tareas").tap(); await btn(page, "Terminar «Regar las plantas»").tap(); }, async () => (await task(page, /Regar/)).status === "done");
  await does("marcar un hábito", async () => { await nav("Hábitos").tap(); await btn(page, "Hecho: Leer").tap(); }, async () => (await db(page, "habitLogs")).some((log) => log.state === "done"));
  await does("dejar algo para mañana", async () => { await page.locator(".move").getByRole("button", { name: "Más", exact: true }).tap(); await page.getByRole("button", { name: "Ahora no, mañana" }).or(page.getByRole("menuitem", { name: "Ahora no, mañana" })).tap(); }, async () => (await db(page, "events")).some((event) => event.type === "postponed"));
  await does("ver el calendario", async () => { await page.getByRole("navigation", { name: "Secciones principales" }).getByRole("button", { name: "Más" }).tap(); await page.getByRole("link", { name: "Calendario" }).tap(); await page.waitForURL("**/calendario**"); }, async () => /calendario/.test(page.url()));
  await does("decir que hay poca energía", () => page.locator("label", { hasText: "Baja" }).first().tap(), async () => (await energy()) === "low" || (await page.getByRole("radio", { name: "Baja" }).isChecked()));
  await does("un solo paso en un mal día", async () => { await page.getByRole("link", { name: /modo rescate/i }).first().tap(); await btn(page, "Dame solo un paso").tap(); }, async () => (await page.locator(".move h2").count()) === 1);
  // Undoing is measured from the moment something has just been done.
  await go(page, "/tareas"); await btn(page, "Terminar «Ordenar los papeles»").tap(); await page.evaluate(() => sessionStorage.setItem("toques", 0)); await btn(page, "Deshacer").tap(); await settled(page);
  spent["deshacer lo último"] = await page.evaluate(() => Number(sessionStorage.getItem("toques")));
  check("deshacer lo último: sale bien", (await task(page, /papeles/)).status !== "done"); check("deshacer lo último: 1 como mucho", spent["deshacer lo último"] <= 1, spent["deshacer lo último"]);
  console.log(Object.entries(LIMITS).map(([name, limit]) => `${spent[name]} de ${limit}  ${name}`).join("\n"));
  check("sin errores", !errors.length, errors.join("\n"));
  await context.close();
});
