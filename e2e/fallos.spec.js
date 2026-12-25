import { expect, test } from "@playwright/test";
import { add, btn, calm, check, clean, db, go, open, settled, task, text, toast } from "./helpers";

/** From here on, this browser refuses to store anything, as when the disk is full. */
const breakSaving = (page) => page.evaluate(() => {
  window.__put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function () { throw new DOMException("No space", "QuotaExceededError"); };
});
const repairSaving = (page) => page.evaluate(() => { IDBObjectStore.prototype.put = window.__put; });

test.describe("Cuando algo falla", () => {
  test("si no se puede guardar, no dice que está guardado ni pierde lo escrito", async ({ browser }) => {
    const [context, page] = await open(browser);
    await calm(page);
    await go(page, "/tareas");
    await breakSaving(page);
    await add(page, "Regar el ficus");
    check("lo dice", /No se ha podido guardar/.test(await toast(page)), await toast(page));
    check("no enseña lo que no está guardado", !(await page.locator("main").getByRole("link", { name: "Regar el ficus" }).count()));
    check("lo escrito sigue ahí", /Regar el ficus/.test((await text(page)) + (await toast(page)) + (await page.getByLabel("Tarea nueva", { exact: true }).inputValue())));
    await repairSaving(page);
    await btn(page.locator(".toast"), "Reintentar").click();
    await settled(page);
    check("al reintentar, una sola vez", (await db(page, "tasks")).filter((item) => /ficus/.test(item.title)).length === 1);
    await context.close();
  });

  test("dos pestañas que cambian la misma tarea no se pisan", async ({ browser }) => {
    const [context, one] = await open(browser);
    await calm(one);
    await go(one, "/tareas");
    await add(one, "Regar el ficus");
    const { id } = await task(one, /ficus/), two = await context.newPage();
    // The second tab does not hear the first one: what it has on screen is old.
    await two.addInitScript(() => { window.BroadcastChannel = class { postMessage() {} addEventListener() {} removeEventListener() {} close() {} }; });
    await go(two, `/tareas/${id}`);
    await go(one, `/tareas/${id}`);
    await btn(one, "Terminada").click();
    await settled(one);
    const title = two.getByRole("textbox", { name: /título|nombre/i }).first();
    await title.fill("Regar el ficus grande");
    await title.blur();
    await settled(two);
    const now = (await db(two, "tasks")).find((item) => item.id === id);
    check("se conserva lo de las dos", now.status === "done" && now.title === "Regar el ficus grande", JSON.stringify([now.status, now.title]));
    await context.close();
  });

  test("un error en una pantalla tiene salida", async ({ browser }) => {
    const [context, page] = await open(browser);
    await clean(page);
    const reply = await page.goto("/no-existe");
    await settled(page);
    check("dice que no existe, en español", reply.status() === 404 && /no existe|no está/i.test(await text(page)) && (await page.getByRole("link", { name: /Inicio/ }).count()) > 0, await page.locator("body").innerText());
    await context.close();
  });

  test("sin conexión se puede seguir", async ({ browser }) => {
    const [context, page] = await open(browser);
    await calm(page);
    await go(page, "/tareas");
    await add(page, "Regar el ficus");
    await page.waitForFunction(() => !navigator.serviceWorker || navigator.serviceWorker.ready.then(() => true), null, { timeout: 5000 }).catch(() => {});
    await context.setOffline(true);
    for (const name of ["Calendario", "Hábitos", "Análisis", "Ajolote", "Desbloquear", "Tareas", "Inicio"]) {
      await page.getByRole("link", { name, exact: true }).first().click();
      await expect.soft(page.locator("h1, .move h2").first(), name).toBeVisible();
      await settled(page).catch(() => {});
    }
    const again = await page.reload().catch(() => null);
    check("recargar sin conexión", !!again && (await page.locator("h1").count()) > 0);
    await context.close();
  });

  test("datos dañados o de una versión más nueva se pueden llevar", async ({ browser }) => {
    for (const kind of ["newer", "broken"]) {
      const [context, page] = await open(browser);
      await calm(page);
      await go(page, "/tareas");
      await add(page, "Regar el ficus");
      await page.route("**/en-blanco", (route) => route.fulfill({ contentType: "text/html", body: "<p>" }));
      await page.goto("/en-blanco");
      await page.evaluate((kind) => new Promise((done) => indexedDB.databases().then(([{ name, version }]) => {
        const request = indexedDB.open(name, kind === "newer" ? version + 5 : version);
        request.onsuccess = () => {
          if (kind === "newer") { request.result.close(); return done(); }
          const tx = request.result.transaction(["tasks", "habits"], "readwrite");
          tx.objectStore("tasks").put({ id: "rota", title: 7, microactions: "no" });
          tx.objectStore("habits").put({ id: "roto" });
          tx.oncomplete = () => { request.result.close(); done(); };
        };
      })), kind);
      await page.goto("/");
      await settled(page).catch(() => {});
      const shown = await text(page).catch(() => "");
      if (kind === "newer") {
        check("no culpa a la ventana privada", !/privada/.test(shown), shown);
        const [file] = await Promise.all([page.waitForEvent("download", { timeout: 4000 }), btn(page, "Descargar mis datos tal como están").click({ timeout: 4000 })]);
        check("se los lleva", !!file);
      } else check("con un registro dañado, lo demás se abre", /Siguiente paso/.test(shown), shown);
      await context.close();
    }
  });
});
