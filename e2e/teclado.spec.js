import AxeBuilder from "@axe-core/playwright";
import { test } from "@playwright/test";
import { add, AI, box, btn, calm, check, db, go, open, PHONE, put, settled, task, TODAY } from "./helpers";
import { full, PAGES } from "./life";

const axe = async (page, name) => { const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze(); check(`axe, ${name}`, !violations.length, violations.map((item) => `${item.id}: ${item.nodes.map((node) => node.target.join(" ")).slice(0, 4).join(" | ")}`).join("\n")); };
/** What has the focus and whether it shows: something in it or around it must look different from when it has none. */
const focus = (page) => page.evaluate(() => {
  const item = document.activeElement, box = item?.getBoundingClientRect();
  const parts = item ? [item, ...item.querySelectorAll(".hit"), item.nextElementSibling, item.parentElement, item.parentElement?.parentElement, item.parentElement?.parentElement?.parentElement].filter(Boolean) : [];
  const look = () => parts.map((part) => { const style = getComputedStyle(part); return [style.outlineStyle, style.boxShadow, style.borderColor, style.stroke, style.strokeWidth, style.transform].join(); }).join("|");
  const now = look(); let ring = false;
  if (item && item !== document.body) { item.blur(); ring = look() !== now; item.focus({ preventScroll: true }); ring ||= getComputedStyle(item).outlineStyle !== "none"; }
  return { tag: item?.tagName, name: (item?.getAttribute("aria-label") || item?.innerText || item?.id || "").trim().slice(0, 60), seen: !!box && box.width > 0 && box.bottom > 0 && box.top < innerHeight, ring };
});
/** Moves with the keyboard until what is wanted has the focus. */
async function reach(page, words, key = "Tab", most = 80) {
  for (let i = 0; i < most; i++) { await page.keyboard.press(key); const now = await focus(page); if (words.test(now.name)) { check(`se ve dónde está: ${now.name}`, now.ring && now.seen, JSON.stringify(now)); return true; } }
  check(`se llega con el teclado a ${words}`, false, JSON.stringify(await focus(page)));
  return false;
}

/** Downloads, sounds and the print window are not seen in the page. */
const SILENT = /Imprimir|borrar todo|^CSV|^Escucharlo$|^Sigue en pie$/i;
test.describe("Teclado y accesibilidad", () => {
  test("un día entero sin ratón: crear, empezar, terminar, deshacer y mover", async ({ browser }) => {
    const [context, page] = await open(browser);
    await calm(page); await go(page, "/tareas");
    await page.getByLabel("Tarea nueva").focus(); await page.keyboard.type("Pagar la luz"); await page.keyboard.press("Enter"); await settled(page);
    check("el foco sigue en el campo", /Tarea nueva/.test(await page.evaluate(() => document.activeElement.getAttribute("aria-label") ?? document.activeElement.labels?.[0]?.innerText ?? "")), JSON.stringify(await focus(page)));
    await go(page, "/"); await reach(page, /^Empezar/); await page.keyboard.press("Enter"); await page.waitForURL("**/empezar/**"); await settled(page);
    check("el foco va al paso", (await focus(page)).tag === "H1", JSON.stringify(await focus(page)));
    await reach(page, /^Hecho$/); await page.keyboard.press("Enter"); await settled(page);
    check("y a lo que ha pasado", (await focus(page)).tag === "H1", JSON.stringify(await focus(page)));
    await reach(page, /^Deshacer$/); await page.keyboard.press("Enter"); await settled(page);
    check("deshecho", !(await task(page, /luz/)).microactions[0].doneAt); check("el foco no se pierde", (await focus(page)).tag !== "BODY", JSON.stringify(await focus(page)));
    // What the mouse drags, the keyboard writes.
    const { id } = await task(page, /luz/); await go(page, `/tareas/${id}`);
    await reach(page, /^Detalles/); await page.keyboard.press("Enter"); await settled(page); await reach(page, /^(Elegir un rato|Añadir otro rato)$/); await page.keyboard.press("Enter"); await settled(page);
    const date = page.locator('main input[type="date"]:visible').first(); check("se puede poner en el calendario escribiendo", (await date.count()) === 1);
    await context.close();
  });
  test("en ninguna pantalla el foco queda atrapado, y se puede saltar el menú", async ({ browser }) => {
    test.setTimeout(90_000);
    const [context, page] = await open(browser);
    await calm(page); await full(page);
    for (const path of ["/", "/tareas", "/tareas/larga", "/calendario?vista=semana", "/habitos", "/analisis", "/ajolote", "/avisos", "/configuracion/apariencia", "/desbloquear"]) {
      await go(page, path); await page.evaluate(() => { document.activeElement?.blur?.(); });
      const seen = []; let blind = null;
      for (let i = 0; i < 45; i++) { await page.keyboard.press("Tab"); const now = await focus(page); if (now.tag !== "BODY" && (!now.ring || !now.seen)) blind ??= now; seen.push(`${now.tag} ${now.name}`); if (i === 0) check(`${path}: saltar al contenido`, /ir al contenido/i.test(now.name), now.name); }
      check(`${path}: avanza`, new Set(seen).size > 8, seen.slice(-6).join(" / ")); check(`${path}: siempre se ve el foco`, !blind, JSON.stringify(blind));
    }
    await context.close();
  });
  test("ventanas, menús, errores y avisos abiertos", async ({ browser }) => {
    test.setTimeout(90_000);
    const [context, page] = await open(browser);
    await calm(page); await full(page);
    const dialog = async (name) => { const opened = page.locator("dialog[open]"); await opened.waitFor(); await axe(page, name); check(`${name}: el foco entra`, await page.evaluate(() => !!document.activeElement?.closest("dialog"))); await page.keyboard.press("Escape"); await settled(page); check(`${name}: Escape cierra`, !(await opened.count())); check(`${name}: el foco vuelve`, (await focus(page)).tag !== "BODY", JSON.stringify(await focus(page))); };
    await go(page, "/calendario?vista=semana"); await page.locator(".entry").first().click(); await dialog("ficha del calendario");
    const all = await db(page, "tasks"); await put(page, { tasks: [{ ...all.find((item) => item.id === "larga"), status: "archived" }], blocks: [] });
    await go(page, "/tareas/larga"); await btn(page, /para siempre/, false).first().click(); await dialog("eliminar para siempre");
    // Every folded part open at once.
    for (const path of ["/tareas/larga", "/habitos/lento", "/configuracion/datos", "/configuracion/asistente", "/analisis?vista=tareas"]) { await go(page, path); await page.evaluate(() => document.querySelectorAll("main details").forEach((item) => { item.open = true; })); await settled(page); await axe(page, `${path} con todo abierto`); }
    await go(page, "/tareas"); await add(page, "Con aviso"); await axe(page, "mensaje de abajo");
    await context.close();
    const [other, chat] = await open(browser, { baseURL: AI, locked: true });
    await calm(chat); await go(chat, "/configuracion/asistente#acceso"); await chat.locator("#codigo-ia").fill("nada-que-ver-1"); await btn(chat, "Abrir la IA").click(); await chat.locator("#codigo-ia-error").waitFor();
    check("el error está unido a su campo", (await chat.locator("#codigo-ia").getAttribute("aria-describedby")) === "codigo-ia-error"); await axe(chat, "error del código");
    await other.close();
  });
  test("con el teclado del móvil abierto, lo que se escribe se ve", async ({ browser }) => {
    const [context, page] = await open(browser, { ...PHONE, viewport: { width: 390, height: 430 } });
    await calm(page);
    for (const [path, field] of [["/desbloquear", "textarea[id^=soltar]"], ["/tareas", '[aria-label="Tarea nueva"], main input'], ["/", "textarea[id^=soltar]"], ["/habitos", "main input"]]) {
      await go(page, path); const input = page.locator(field).first(); await input.tap(); await input.pressSequentially("Hola"); await settled(page);
      const state = await input.evaluate((item) => { const box = item.getBoundingClientRect(), top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2); return { inside: box.top >= 0 && box.bottom <= innerHeight, clear: top === item || item.contains(top) }; });
      check(`${path}: el campo se ve entero y nada lo tapa`, state.inside && state.clear, JSON.stringify(state));
    }
    await context.close();
  });
  test("cada control que se ve hace algo o dice por qué no", async ({ browser }) => {
    test.setTimeout(120_000);
    const [context, page, errors] = await open(browser);
    await calm(page); await full(page);
    const quiet = [];
    for (const path of PAGES) {
      await go(page, path);
      const names = await page.locator("main button:visible:enabled").evaluateAll((items) => items.map((item) => (item.getAttribute("aria-label") || item.innerText).trim()));
      const wanted = [...new Set(names)].filter((name) => name && !SILENT.test(name)).slice(0, 14);
      for (const name of wanted) {
        if (new URL(page.url()).pathname + new URL(page.url()).search !== path) await go(page, path);
        const target = page.locator("main").getByRole("button", { name, exact: true }).first();
        if (!(await target.isVisible().catch(() => false)) || (await target.isDisabled())) continue;
        const pressed = (await target.getAttribute("aria-pressed")) === "true" || (await target.getAttribute("aria-current"));
        await page.evaluate(() => { window.moved = 0; new MutationObserver((list) => { window.moved += list.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); window.clicked = 0; HTMLInputElement.prototype.click = function () { window.moved++; }; });
        await target.click({ timeout: 2000 }).catch((error) => quiet.push(`${path}: ${name} (${String(error.message).split("\n")[0]})`));
        await page.waitForTimeout(60);
        const alive = await page.evaluate(() => window.moved ?? 1).catch(() => 1);
        if (!alive && !pressed) quiet.push(`${path}: ${name}`);
        if (await page.locator("dialog[open]").count()) await page.keyboard.press("Escape");
      }
    }
    check("ningún botón mudo", !quiet.length, quiet.join("\n")); check("ningún error", !errors.length, errors.join("\n"));
    await context.close();
  });
});
void TODAY; void box;
