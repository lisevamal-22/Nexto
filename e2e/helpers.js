import { readFileSync } from "node:fs";
import { expect } from "@playwright/test";

/** Every test lives on this day, a Thursday, whatever the real date is. */
export const TODAY = "2026-12-24";
export const NOW = `${TODAY}T11:20:00+01:00`;
export const DEMO = "http://localhost:3100",
  AI = "http://localhost:3101";
/** The code of the server that has an AI, which is false. */
export const CODE = "codigo-de-prueba";
export const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const madrid = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" });
export const dayIn = (instant) => madrid.format(new Date(instant));
export const day = (n) => dayIn(Date.parse(NOW) + n * 864e5);
export const at = (iso) => new Date(iso);

/** Notes a failure and goes on, so one run shows everything that is wrong. */
export const check = (name, right, detail = "") => expect.soft(!!right, right ? name : `${name}: ${String(detail).slice(0, 900)}`).toBe(true);
export const watch = (page, errors) => {
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
};

/** The energy of the day is asked on opening Inicio. Whoever does not come to test that has already said "not now", whatever day the clock of the test says. */
export const answered = (context) =>
  context.addInitScript(() => {
    const read = Storage.prototype.getItem, day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" });
    Storage.prototype.getItem = function (key) { return key === "nexto-energy" ? day.format(new Date()) : read.call(this, key); };
  });
/** A person with nothing saved, in Madrid. `now` is the time their clock shows. */
export async function open(browser, { asked = false, ...options } = {}, now = NOW) {
  const context = await browser.newContext({ baseURL: DEMO, viewport: { width: 1440, height: 900 }, locale: "es-ES", timezoneId: "Europe/Madrid", serviceWorkers: "block", ...options });
  if (options.baseURL === AI && !options.locked) await context.request.post(`${AI}/api/assistant/access`, { headers: { origin: AI }, data: { code: CODE } });
  await context.clock.install({ time: new Date(now) });
  if (!asked) await answered(context);
  const page = await context.newPage(),
    errors = [];
  page.setDefaultTimeout(8000);
  watch(page, errors);
  return [context, page, errors];
}

/** Waits for what was started to be saved and drawn: the browser writes in order, so a new transaction ends after the earlier ones. */
export const settled = (page) =>
  page.evaluate(async () => {
    const quiet = () =>
      new Promise((done) => {
        let last = setTimeout(finish, 60);
        const limit = setTimeout(finish, 1500),
          observer = new MutationObserver(() => {
            clearTimeout(last);
            last = setTimeout(finish, 60);
          });
        observer.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
        function finish() {
          clearTimeout(last);
          clearTimeout(limit);
          observer.disconnect();
          done();
        }
      });
    await quiet();
    const [found] = await indexedDB.databases();
    if (!found) return;
    await new Promise((done) => {
      const request = indexedDB.open(found.name);
      request.onsuccess = () => {
        const base = request.result,
          tx = base.transaction([...base.objectStoreNames], "readwrite");
        tx.objectStore(base.objectStoreNames[0]).count();
        tx.oncomplete = tx.onabort = () => {
          base.close();
          done();
        };
      };
      request.onerror = () => done();
    });
    await quiet();
  });
export async function go(page, path, selector = "h1") {
  await page.goto(path);
  await page.waitForSelector(selector);
  await settled(page);
}
export const btn = (where, name, exact = true) => where.getByRole("button", { name, exact });
export const text = (page) => page.locator("main").innerText();
export const toast = (page) => page.locator(".toast").innerText();

// --- What is stored --------------------------------------------------------------------

export const db = (page, store) =>
  page.evaluate(
    (store) =>
      new Promise((done, fail) => {
        indexedDB.databases().then(([{ name }]) => {
          const request = indexedDB.open(name);
          request.onsuccess = () => {
            const all = request.result.transaction(store).objectStore(store).getAll();
            all.onsuccess = () => {
              request.result.close();
              done(all.result);
            };
          };
          request.onerror = fail;
        });
      }),
    store,
  );
export const put = (page, records) =>
  page.evaluate(
    (records) =>
      new Promise((done, fail) => {
        indexedDB.databases().then(([{ name }]) => {
          const request = indexedDB.open(name);
          request.onsuccess = () => {
            const names = Object.keys(records).filter((key) => records[key].length);
            if (!names.length) {
              request.result.close();
              return done();
            }
            const tx = request.result.transaction(names, "readwrite");
            for (const key of names) for (const record of records[key]) tx.objectStore(key).put(record);
            tx.oncomplete = () => {
              request.result.close();
              done();
            };
            tx.onerror = () => fail(tx.error);
          };
          request.onerror = fail;
        });
      }),
    records,
  );
export const seed = (page, store, rows) => put(page, { [store]: rows });
export const seedAll = put;
export const task = async (page, words) => (await db(page, "tasks")).filter((item) => words.test(item.title)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
export const blocks = async (page, id) => (await db(page, "blocks")).filter((block) => block.taskId === id);
export const pts = async (page) => (await db(page, "rewards")).reduce((sum, reward) => sum + reward.points, 0);
export const logs = async (page, name) => {
  const habit = (await db(page, "habits")).find((item) => item.name === name);
  return habit ? (await db(page, "habitLogs")).filter((log) => log.habitId === habit.id) : [];
};
export const me = async (page) => (await db(page, "preferences"))[0];
export const prefs = async (page, over) => put(page, { preferences: [{ ...(await me(page)), ...over }] });

/** Leaves in this browser the data of someone who used an earlier version, before the app opens it. */
export async function useProfile(page, version) {
  const profile = JSON.parse(readFileSync(`${__dirname}/profiles/v${version}.json`, "utf8"));
  await page.route("**/en-blanco", (route) => route.fulfill({ contentType: "text/html", body: "<p>" }));
  await page.goto("/en-blanco");
  await page.evaluate(
    (profile) =>
      new Promise((done, fail) => {
        const request = indexedDB.open(profile.name, profile.version);
        request.onupgradeneeded = () => {
          for (const name of Object.keys(profile.stores)) {
            const store = request.result.createObjectStore(name, { keyPath: "id" });
            if (name === "changeLog") store.createIndex("at", "at");
          }
        };
        request.onsuccess = () => {
          const tx = request.result.transaction(Object.keys(profile.stores), "readwrite");
          for (const [name, records] of Object.entries(profile.stores)) for (const record of records) tx.objectStore(name).put(record);
          tx.oncomplete = () => {
            request.result.close();
            done();
          };
        };
        request.onerror = fail;
      }),
    profile,
  );
  return profile.stores;
}
/** The same data as a backup file of that version. */
export function copyOf(version) {
  const { stores } = JSON.parse(readFileSync(`${__dirname}/profiles/v${version}.json`, "utf8"));
  const data = Object.fromEntries(
    Object.entries(stores)
      .filter(([name]) => name !== "changeLog")
      .map(([name, records]) => [name, Object.fromEntries(records.map((record) => [record.id, record]))]),
  );
  return { name: `nexto-v${version}.json`, mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "nexto", version, savedAt: NOW, data })) };
}

// --- What a person does ----------------------------------------------------------------

export const clean = async (page) => {
  await go(page, "/", ".move h2");
  await btn(page, "Borrar ejemplos").click();
  await settled(page);
};
/** Without the panel for big things, which would cover what is being tested. */
export const calm = async (page) => {
  await clean(page);
  await prefs(page, { celebrations: false });
  await go(page, "/", ".move h2");
};
export const box = (page) => page.locator("textarea[id^=soltar]");
export const talk = async (page, words) => {
  await box(page).fill(words);
  await btn(page, "Ordenar").click();
  await page.waitForFunction(() => document.querySelector("textarea[id^=soltar]").value === "" || document.querySelector(".composer-error"));
  await settled(page);
  return (await last(page).count()) ? last(page).innerText() : "";
};
export const last = (page) => page.locator(".thread > li.assistant").last();
export const add = async (page, words, label = "Tarea nueva") => {
  await page.getByLabel(label, { exact: true }).fill(words);
  await page.keyboard.press("Enter");
  await settled(page);
};
export const habit = async (page, words) => {
  await page.getByLabel("Hábito nuevo").fill(words);
  await btn(page, "Crear").click();
  await settled(page);
};
/** From the menu of the next step. */
export const energy = async (page, level) => {
  await btn(page.locator(".move"), "Más").click();
  await btn(page, "Cambiar mi energía").click();
  await page.locator(".energy-card").getByRole("button", { name: level }).click();
  await settled(page);
};
export const row = (page, name) => page.locator(".habit-row", { has: page.getByRole("link", { name, exact: true }) }).first();
export const pop = (page) => page.locator("aside.reminder");
export const run = async (page, ms) => {
  await page.clock.runFor(ms);
  await settled(page);
};
export const totals = async (page) => (await page.locator(".totals .total strong").allInnerTexts()).map((figure) => Number(figure.replace(".", "")));

// --- How it looks ----------------------------------------------------------------------

export const over = async (page, name) => {
  const wide = await page.evaluate(() => [
    document.documentElement.scrollWidth - innerWidth,
    [...document.querySelectorAll("main *")]
      .filter((item) => item.getBoundingClientRect().right > innerWidth + 1 && !item.closest(".views,.table-scroll"))
      .slice(0, 2)
      .map((item) => item.outerHTML.slice(0, 90)),
  ]);
  check(`sin desborde en ${name}`, wide[0] <= 0, JSON.stringify(wide));
};
export const small = async (page, name) => {
  const found = await page.evaluate(() =>
    [...document.querySelectorAll("button,a,select,textarea,summary,input:not([type=radio]):not([type=checkbox])")]
      .filter((item) => {
        const { width, height } = item.getBoundingClientRect();
        return width && !item.closest(".skip-link") && (height < 43.5 || width < 43.5);
      })
      .map((item) => `${item.outerHTML.slice(0, 90)} ${Math.round(item.getBoundingClientRect().width)}x${Math.round(item.getBoundingClientRect().height)}`),
  );
  check(`se toca bien en ${name}`, !found.length, found.slice(0, 4).join("\n"));
};
