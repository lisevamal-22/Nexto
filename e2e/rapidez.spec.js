import { test } from "@playwright/test";
import { answered, check, clean, day, go, prefs, settled } from "./helpers";

/** Three thousand tasks and twenty habits with two years behind, on a machine four times slower. */
export async function many(page) {
  await page.evaluate(({ today, last }) => new Promise((done) => indexedDB.databases().then(([{ name }]) => {
    const request = indexedDB.open(name);
    request.onsuccess = () => {
      const base = request.result, tx = base.transaction(["tasks", "projects", "habits", "habitLogs", "events", "blocks", "rewards"], "readwrite"), common = { rev: "", example: false };
      const put = (store, record) => tx.objectStore(store).put({ ...common, createdAt: "2026-06-01T09:00:00.000Z", ...record });
      const ago = (days) => new Date(Date.parse(`${today}T10:00:00Z`) - days * 864e5).toISOString();
      for (let i = 0; i < 20; i++) put("projects", { id: `p${i}`, name: `Proyecto ${i}`, description: "", category: "Trabajo", shape: "circle", tone: "blue", startDate: null, targetDate: null, status: "active", statusBefore: null, order: i, firstSteps: [], completedAt: null });
      for (let i = 0; i < 3000; i++) {
        const done = i % 3 !== 0, at = ago(i % 700);
        put("tasks", { id: `t${i}`, createdAt: ago((i % 700) + 3), title: `Tarea número ${i} de la lista`, description: "", category: ["Casa", "Trabajo", "Salud", "Personal"][i % 4], projectId: i % 2 ? `p${i % 20}` : null, tags: [], notes: "", priority: null, prioritySource: null, deadline: i % 7 ? null : last, deadlineConfirmed: true, estimateMin: 20, actualMin: null, energy: "medium", startDifficulty: 2, microactions: [1, 2].map((n) => ({ id: `t${i}m${n}`, title: `Paso ${n}`, minutes: 5, doneAt: done ? at : null })), status: done ? "done" : "todo", postponedUntil: null, dependsOn: [], repeat: null, appointment: false, completedAt: done ? at : null, source: "manual" });
        if (done) { put("events", { id: `e${i}`, createdAt: at, type: "task_done", taskId: `t${i}`, category: "Trabajo", energy: "medium", minutes: null }); put("rewards", { id: `task:t${i}`, createdAt: at, reason: "task", points: 15, sourceId: `t${i}`, day: at.slice(0, 10), amount: null }); }
        else if (i % 9 === 0) put("blocks", { id: `b${i}`, taskId: `t${i}`, day: ago(-(i % 30)).slice(0, 10), start: null, minutes: 20 });
      }
      for (let i = 0; i < 20; i++) {
        put("habits", { id: `h${i}`, name: `Hábito ${i}`, description: "", notes: "", category: "Salud", shape: "circle", tone: "sage", effort: "low", time: null, startDay: ago(730).slice(0, 10), plans: [{ from: ago(730).slice(0, 10), rule: { kind: "every", days: [], every: 1, times: 1, min: 1, max: 1 }, measure: null }], versions: null, pauses: [], reminder: null, status: "active" });
        for (let k = 1; k < 730; k++) if ((k + i) % 5) { const at = ago(k), of = at.slice(0, 10); put("habitLogs", { id: `h${i}@${of}`, createdAt: at, habitId: `h${i}`, day: of, state: "done", entries: [{ at, amount: null, level: null, energy: "medium" }], target: null }); }
      }
      tx.oncomplete = () => { base.close(); done(); };
    };
  })), { today: day(0), last: day(5) });
}
/** From the gesture to the first frame that shows the result, inside the page. */
const time = (page, action, selector, gone = false) => page.evaluate(([action, selector, gone]) => new Promise((done) => {
  const target = document.querySelector(action), start = performance.now();
  const look = () => { const there = !!document.querySelector(selector); if (there !== gone) requestAnimationFrame(() => setTimeout(() => done(performance.now() - start))); else requestAnimationFrame(look); };
  target.click(); look();
}), [action, selector, gone]);
/** The middle one of several, so a stumble of the machine does not decide. */
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

test("rapidez: con 3.000 tareas y 20 hábitos cumple los límites @velocidad", async ({ browser }) => {
  test.setTimeout(180_000);
  // Real time: with a pinned clock there would be nothing to measure.
  const context = await browser.newContext({ baseURL: "http://localhost:3100", viewport: { width: 390, height: 844 }, locale: "es-ES", timezoneId: "Europe/Madrid", hasTouch: true, isMobile: true });
  await answered(context);
  const page = await context.newPage(), figures = {};
  await clean(page); await many(page); await prefs(page, { setup: "done", pastCounted: true, celebrations: false });
  await go(page, "/", ".move h2");
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const measure = async (name, limit, times, one) => { const list = []; for (let i = 0; i < times; i++) list.push(await one(i)); figures[name] = [Math.round(middle(list)), limit]; };
  await measure("Inicio en la segunda visita", 2000, 3, async () => { await page.goto("/"); await page.waitForSelector(".move h2"); return page.evaluate(() => performance.now()); });
  await settled(page);
  for (const [name, href, selector] of [["Tareas", "/tareas", ".views"], ["Hábitos", "/habitos", ".views"]]) await measure(`cambiar a ${name}`, 500, 3, async () => { await page.goto("/"); await page.waitForSelector(".move h2"); await page.waitForTimeout(1200); return time(page, `.bottom-bar a[href="${href}"]`, selector); });
  for (const [name, href, selector] of [["Calendario", "/calendario", ".views"], ["Análisis", "/analisis", ".totals, .figure"], ["Ajolote", "/ajolote", ".room"]]) await measure(`cambiar a ${name}`, 500, 3, async () => { await page.goto("/"); await page.waitForSelector(".move h2"); await page.waitForTimeout(1200); await page.locator(".bottom-bar button").click(); return time(page, `.more-sheet a[href="${href}"]`, selector); });
  await go(page, "/habitos");
  await measure("marcar un hábito", 100, 5, async () => { const ms = await page.evaluate(() => new Promise((done) => { const all = '.habit-button[data-state="done"]', before = document.querySelectorAll(all).length, start = performance.now(); document.querySelector(".habit-button:not([data-state])").click(); const look = () => document.querySelectorAll(all).length !== before || document.querySelectorAll(".habit-button:not([data-state])").length === 0 ? requestAnimationFrame(() => setTimeout(() => done(performance.now() - start))) : requestAnimationFrame(look); look(); })); await settled(page); return ms; });
  const typing = (selector) => async () => page.evaluate((selector) => new Promise((done) => {
    const field = document.querySelector(selector), write = Object.getOwnPropertyDescriptor(field.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value").set, start = performance.now();
    write.call(field, `${field.value}a`); field.dispatchEvent(new Event("input", { bubbles: true }));
    requestAnimationFrame(() => setTimeout(() => done(performance.now() - start)));
  }), selector);
  await go(page, "/tareas?vista=todas");
  await measure("buscar en Todas, por letra", 50, 5, typing('main input[type="search"], main input[type="text"]'));
  await go(page, "/desbloquear", "textarea");
  await measure("escribir al asistente, por letra", 50, 5, typing("textarea[id^=soltar]"));
  // At rest: how much of ten seconds the page keeps the processor busy.
  const busy = async (path) => { await go(page, path); await page.waitForTimeout(2500); await cdp.send("Performance.enable"); const read = async () => (await cdp.send("Performance.getMetrics")).metrics.find((item) => item.name === "TaskDuration").value; const before = await read(); await page.waitForTimeout(5000); return Math.round((await read() - before) * 200) / 10; };
  figures["ajolote en reposo, % de procesador"] = [await busy("/ajolote"), 15];
  console.log(Object.entries(figures).map(([name, [now, limit]]) => `${now > limit ? "NO" : "sí"}  ${name}: ${now} (límite ${limit})`).join("\n"));
  for (const [name, [now, limit]] of Object.entries(figures)) check(name, now <= limit, `${now}, límite ${limit}`);
  await context.close();
});
