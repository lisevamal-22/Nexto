import AxeBuilder from "@axe-core/playwright";
import { test } from "@playwright/test";
import { full, PAGES } from "./life";
import { check, clean, go, open, prefs, settled } from "./helpers";

const layout = (page) => page.evaluate(() => {
  const name = (item) => `${item.tagName.toLowerCase()}.${String(item.className?.baseVal ?? item.className).split(" ").join(".")} «${(item.textContent ?? "").trim().slice(0, 30)}»`;
  const shown = (item) => { const box = item.getBoundingClientRect(); return box.width > 0 && box.height > 0 && item.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true }); };
  const scrolls = (item) => !!item.closest(".views, .table-scroll, .month, .week, [data-scroll]") ;
  const wide = document.documentElement.scrollWidth - innerWidth;
  const out = [...document.querySelectorAll("main *")].filter((item) => shown(item) && !item.closest("svg") && !scrolls(item) && item.getBoundingClientRect().right > innerWidth + 1).slice(0, 2).map(name);
  const cut = [...document.querySelectorAll("main :is(h1,h2,h3,p,a,button,span,strong,small)")].filter((item) => shown(item) && !item.closest(".sr-only, svg") && item.scrollWidth > item.clientWidth + 2 && item.clientWidth > 0 && getComputedStyle(item).overflowX === "hidden" && getComputedStyle(item).textOverflow !== "ellipsis").slice(0, 2).map(name);
  // Seven days in a row do not reach 44 px each on a narrow screen: they keep the height.
  const small = [...document.querySelectorAll("button, a, select, textarea, summary, input:not([type=radio]):not([type=checkbox])")].filter((item) => { const box = item.getBoundingClientRect(); return shown(item) && !item.closest(".skip-link") && (box.height < 43.5 || box.width < (item.closest(".month-days") ? 36 : 43.5)); }).slice(0, 2).map((item) => `${name(item)} ${Math.round(item.getBoundingClientRect().width)}x${Math.round(item.getBoundingClientRect().height)}`);
  // Anything fixed at the bottom must leave the end of the page in view.
  scrollTo({ top: 1e6, behavior: "instant" });
  const bar = document.querySelector(".bottom-bar"), top = bar && shown(bar) ? bar.getBoundingClientRect().top : innerHeight;
  const under = [...document.querySelectorAll("main :is(button, a, input, select)")].filter((item) => shown(item) && !item.closest("[class*=fixed]") && item.getBoundingClientRect().top < innerHeight && item.getBoundingClientRect().bottom > top + 2).slice(0, 2).map(name);
  scrollTo({ top: 0, behavior: "instant" });
  return [wide > 0 && `se sale ${wide}px`, out.length && `fuera: ${out.join(" / ")}`, cut.length && `cortado: ${cut.join(" / ")}`, small.length && `pequeño: ${small.join(" / ")}`, under.length && `tapado: ${under.join(" / ")}`].filter(Boolean).join("; ");
});
const SIZES = [["360", 360, 740], ["390", 390, 844], ["tableta", 768, 1024], ["tableta tumbada", 1024, 768], ["ordenador", 1440, 900], ["móvil tumbado", 844, 390]];

test.describe("Pantallas", () => {
  for (const [name, width, height] of SIZES) test(`nada se sale, se corta ni queda tapado: ${name}`, async ({ browser }) => {
    const [context, page, errors] = await open(browser, { viewport: { width, height }, hasTouch: width < 1100 });
    await clean(page); await full(page); await prefs(page, { setup: "done" });
    for (const path of PAGES) { await go(page, path); const found = await layout(page); check(path, !found, found); }
    check("sin errores", !errors.length, errors.join("\n"));
    await context.close();
  });
  for (const [name, width, theme] of [["claro, ordenador", 1440, "light"], ["oscuro, ordenador", 1440, "dark"], ["claro, móvil", 390, "light"], ["oscuro, tableta", 768, "dark"]]) test(`accesibilidad: ${name}`, async ({ browser }) => {
    const [context, page] = await open(browser, { viewport: { width, height: 900 }, colorScheme: theme, reducedMotion: "reduce" });
    await clean(page); await full(page); await prefs(page, { setup: "done", theme });
    for (const path of PAGES) {
      await go(page, path);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      check(path, !violations.length, violations.map((item) => `${item.id} (${item.impact}): ${item.nodes.slice(0, 2).map((node) => node.html.slice(0, 130)).join(" / ")}`).join("\n"));
    }
    await context.close();
  });
  test("vacío, sin nada creado", async ({ browser }) => {
    const [context, page] = await open(browser, { viewport: { width: 768, height: 1024 } });
    await clean(page);
    for (const path of PAGES.filter((path) => !/larga|grande|lento|calma/.test(path))) { await go(page, path); const found = await layout(page); check(path, !found, found); }
    for (const path of ["/tareas/no-esta", "/tareas/proyecto/no-esta", "/habitos/no-esta", "/habitos/rutina/no-esta", "/empezar/no-esta"]) { await page.goto(path); await settled(page); check(`${path} tiene salida`, await page.locator("main a").count() > 0); }
    await context.close();
  });
});
