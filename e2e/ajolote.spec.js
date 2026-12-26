import { test } from "@playwright/test";
import { add, at, btn, calm, check, clean, day, db, go, habit, last, logs, open, over, PHONE, pts, seed, settled, small, talk, task, text, watch } from "./helpers";
const out = (name) => test.info().outputPath(name);

const gain = (n, day = "2026-12-01", id = "s") => {
  const t = day + "T10:00:00.000Z";
  return Array.from({ length: n }, (_, i) => ({
    id: `task:${id}${i}`,
    rev: "s",
    example: false,
    createdAt: t,
    updatedAt: t,
    reason: "task",
    sourceId: id + i,
    points: 10,
    day,
    amount: null,
    category: i % 2 ? "Casa" : "Trabajo",
    projectId: null,
  }));
};
const level = async (p) => {
  const t = await p.locator(".level").innerText();
  return Number(t.match(/Nivel (\d)/)?.[1]);
};
const has = async (p, id) => (await db(p, "rewards")).some((r) => r.id === id);
const FIG = /\bpuntos?\b|\+\d|\bnivel\b|\blogros?\b/i;
async function points(b) {
  const [c, p, e] = await open(b);
  await p.clock.setSystemTime(at("2026-12-24T10:00:00+01:00"));
  await clean(p);
  await go(p, "/tareas");
  await add(p, "Regar el ficus");
  const t = await task(p, /ficus/);
  for (let i = 0; i < 10; i++) {
    await go(p, "/tareas/" + t.id);
    await btn(p, "Empezar").click();
    await p.waitForURL("**/empezar/**");
    await settled(p);
  }
  check("3 empezar diez veces paga una", (await db(p, "rewards")).filter((r) => r.reason === "start").length === 1 && (await pts(p)) === 2, await pts(p));
  check("15 nada durante Empezar", (await p.locator(".news").count()) === 0);
  await go(p, "/empezar/" + t.id);
  await btn(p, "Hecho").click();
  await settled(p);
  const x = await pts(p);
  check("1 un paso, 5 más, y la tarea 10 si era el único", [7, 12, 17].includes(x), x);
  await go(p, "/tareas/" + t.id);
  const st = (await task(p, /ficus/)).status;
  if (st !== "done") await btn(p, "Terminada").click();
  await settled(p);
  const full = await pts(p);
  check("1 terminada", full === x + (st === "done" ? 0 : 10), full);
  // reopen and finish again
  await go(p, "/tareas/" + t.id);
  await btn(p, "No está terminada").click();
  await settled(p);
  check("4 reabrir no quita", (await pts(p)) === full);
  await btn(p, "Terminada").click();
  await settled(p);
  check("2 terminar otra vez no paga", (await pts(p)) === full);
  await p.reload();
  await p.waitForSelector("h1");
  await settled(p);
  check("2 recargar no paga", (await pts(p)) === full);
  // two tabs
  const q = await c.newPage();
  watch(q, e);
  await go(p, "/tareas");
  await add(p, "Bajar la basura");
  const u = await task(p, /basura/);
  await go(q, "/tareas/" + u.id);
  await go(p, "/tareas/" + u.id);
  await btn(p, "Terminada").click();
  await settled(p);
  const v = await pts(p);
  const again = btn(q, "Terminada");
  if (await again.count()) await again.click();
  await settled(q);
  check("2 dos pestañas", (await pts(p)) === v && v === full + 10, [full, v, await pts(p)]);
  await q.close();
  // delete
  await go(p, "/ajolote");
  check("barra y nivel", (await level(p)) === 1);
  check("sin errores puntos", !e.length, e.join("\n"));
  await c.close();
}
async function one(b) {
  const [c, p, e] = await open(b);
  await p.clock.setSystemTime(at("2026-12-24T10:00:00+01:00"));
  await clean(p);
  await seed(p, "rewards", gain(5));
  await go(p, "/tareas");
  await add(p, "Colgar el cuadro");
  const t = await task(p, /cuadro/);
  await seed(p, "projects", []);
  await go(p, "/tareas/" + t.id);
  await btn(p, "Terminada").click();
  await settled(p);
  check("14 un solo mensaje", (await p.locator(".news").count()) === 1 && (await p.locator(".toast").count()) === 0);
  const n = await p.locator(".news").innerText();
  check("7 sube de nivel y dice qué llega", /Nivel 2/.test(n) && /Para su cuarto/.test(n), n.replace(/\n/g, " "));
  check("nivel guardado", await has(p, "level:2"));
  await btn(p.locator(".news"), "Deshacer").click();
  await settled(p);
  check("5 un Deshacer lo quita todo", (await pts(p)) === 50 && !(await has(p, "level:2")) && (await task(p, /cuadro/)).status !== "done", await pts(p));
  check("5 sin panel", (await p.locator(".news").count()) === 0);
  await btn(p, "Terminada").click();
  await settled(p);
  await btn(p, "Cerrar aviso").click();
  await settled(p);
  check("cerrar cierra todo", (await p.locator(".news,.toast").count()) === 0);
  await btn(p, "No está terminada")
    .click()
    .catch(() => {});
  await settled(p);
  check("7 el nivel no baja", await has(p, "level:2"));
  // 15 writing
  await go(p, "/habitos");
  await habit(p, "leer cada día");
  await p.getByLabel("Hábito nuevo").fill("algo a medias");
  await btn(p, "Hecho: Leer").evaluate((x) => x.click());
  await p.getByLabel("Hábito nuevo").focus();
  await settled(p);
  check("15 escribiendo no aparece", (await p.locator(".news").count()) === 0);
  await p.getByLabel("Hábito nuevo").fill("");
  await settled(p);
  check(
    "15 y luego sí",
    (await p.locator(".news").count()) === 1,
    await p
      .locator(".news")
      .innerText()
      .catch(() => ""),
  );
  await p.clock.runFor(10500);
  await settled(p);
  check("se cierra solo", (await p.locator(".news").count()) === 0);
  check("sin errores mensaje", !e.length, e.join("\n"));
  await c.close();
}
async function partial(b) {
  const [c, p, e] = await open(b);
  await p.clock.setSystemTime(at("2026-12-24T21:30:00+01:00"));
  await clean(p);
  await go(p, "/habitos?vista=rutinas");
  await p.getByLabel("Rutina nueva").fill("Antes de dormir");
  await btn(p, "Crear").click();
  await p.waitForURL("**/rutina/*");
  for (let i = 1; i <= 10; i++) {
    await p.getByLabel("Paso nuevo de la rutina").fill("Paso " + i);
    await p.keyboard.press("Enter");
    await settled(p);
  }
  const id = p.url().split("/").pop();
  await go(p, "/empezar/rutina/" + id);
  for (let i = 0; i < 5; i++) {
    await btn(p, "Hecho").click();
    await settled(p);
  }
  await btn(p, "Terminar por hoy")
    .click()
    .catch(() => {});
  await settled(p);
  const t = await text(p);
  check("6 5 de 10 cuenta", /5 de 10/.test(t) && /también cuenta/.test(t), t.replace(/\n/g, " "));
  check("6 da sus puntos", (await pts(p)) === 50, await pts(p));
  await go(p, "/");
  await settled(p);
  check("8 logro A tu manera", await has(p, "logro:a-tu-manera"));
  check("sin errores a medias", !e.length, e.join("\n"));
  await c.close();
}
/** Every image has arrived. */
const missing = (p, where) => p.evaluate((where) => [...document.querySelectorAll(where + " img")].filter((img) => !img.complete || !img.naturalWidth).map((img) => img.currentSrc || img.src).join(" "), where);
const drawn = (p, where) =>
  p
    .waitForFunction((where) => { const all = [...document.querySelectorAll(where + " img")]; return all.length > 0 && all.every((img) => img.complete && img.naturalWidth > 0); }, where, { timeout: 8000 })
    .then(() => true, () => false);
/** A mood changes for another once its image has arrived, and nothing of the last one stays. */
async function moods(b) {
  const [c, p, e] = await open(b);
  await go(p, "/", ".pet .axolotl");
  check("tranquilo", await drawn(p, ".pet"), await missing(p, ".pet"));
  // Whole, alone and in its place.
  const pose = async (name) => check("se pone " + name, await p.waitForFunction((name) => { const all = [...document.querySelectorAll(".pet .ax-pose")]; return all.length === 1 && all[0].dataset.pose === name && all[0].dataset.state === "here" && [...all[0].querySelectorAll("img")].every((img) => img.naturalWidth > 0); }, name, { timeout: 12_000 }).then(() => true, () => false));
  await pose("calm");
  // The first greeting of all is an achievement. The next ones are only a greeting and, now and then, a surprise.
  for (const [luck, name] of [[0.9, "celebrating"], [0.9, "happy"], [0.1, "surprised"]]) {
    await p.evaluate((luck) => (Math.random = () => luck), luck);
    await p.locator(".pet").click();
    await pose(name);
    await pose("calm");
  }
  check("sin errores estados", !e.length, e.join("\n"));
  await c.close();
}
async function room(b, mob) {
  const tag = mob ? "390" : "1440";
  const [c, p, e] = await open(b, mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  await p.clock.setSystemTime(at("2026-12-24T12:00:00+01:00"));
  await clean(p);
  await go(p, "/ajolote", ".room");
  const lab = () => p.locator(".room").getAttribute("aria-label");
  const l0 = await lab();
  check("12 se describe", /Tu ajolote/.test(l0), l0);
  check("ninguna imagen falta", await drawn(p, ".room"), await missing(p, ".room"));
  await over(p, "cuarto " + tag);
  await btn(p, "Decorar").click();
  await settled(p);
  await over(p, "decorar " + tag);
  if (mob) await small(p, "decorar");
  const how = [];
  for (const s of ["Pared", "Cama", "Cojín", "Alfombra", "Planta", "Objeto", "Juguete", "Luz"]) {
    await p.locator(".places label", { hasText: s }).click();
    await settled(p);
    for (const x of await p.locator(".shelf-item:not([data-mine]):not(.shelf-none)").allInnerTexts()) how.push(x);
  }
  check("13 todo dice cómo llega", how.length >= 15 && how.every((x) => /Con el (nivel \d|logro .+)/.test(x)), how.length);
  await p.locator(".places label", { hasText: "Alfombra" }).click();
  const locked = p.locator(".shelf-item:not([data-mine]):not(.shelf-none)").first();
  await locked.click();
  await settled(p);
  check("12 probar se ve", (await lab()) !== l0 && /Así quedaría/.test(await text(p)));
  check(
    "12 probar no guarda",
    (await db(p, "room")).every((r) => !Object.keys(r.items).length),
  );
  await btn(p, "Quitar la prueba").click();
  await settled(p);
  check("12 vuelve", (await lab()) === l0);
  await btn(p.locator(".shelf"), /^Nada/).or(p.locator(".shelf-none")).first().click();
  await settled(p);
  check("12 quitar es inmediato", !/sobre/.test(await lab()), await lab());
  check("12 se puede deshacer", (await btn(p.locator(".toast"), "Deshacer").count()) === 1);
  await btn(p.locator(".toast"), "Deshacer").click();
  await settled(p);
  check("12 deshecho", (await lab()) === l0);
  await p.locator(".shelf-none").click();
  await settled(p);
  await p.reload();
  await p.waitForSelector(".room");
  await settled(p);
  check("12 sobrevive a recargar", !/sobre/.test(await lab()));
  await seed(p, "rewards", gain(209));
  await go(p, "/tareas");
  await add(p, "Mirar el buzón");
  const t = await task(p, /buzón/);
  await go(p, "/tareas/" + t.id);
  await btn(p, "Terminada").click();
  await settled(p);
  check("7 nivel 8", (await has(p, "level:8")) && (await has(p, "level:5")), (await p.locator(".news").innerText()).replace(/\n/g, " "));
  await go(p, "/ajolote", ".room");
  check("hay cosas nuevas", /cosas nuevas/.test(await text(p)));
  await btn(p, "Decorar").click();
  for (const [s, n] of [
    ["Pared", "Pared de noche"],
    ["Cama", /hoja/i],
    ["Alfombra", /musgo/i],
    ["Objeto", /tarro/i],
    ["Luz", /guirnalda/i],
  ]) {
    await p.locator(".places label", { hasText: s }).click();
    const x = p.locator(".shelf-item[data-mine]", { hasText: n });
    if (await x.count()) await x.first().click();
    await settled(p);
  }
  await settled(p);
  check("sin errores cuarto " + tag, !e.length, e.join("\n"));
  await btn(p, "Saludar").click();
  await settled(p);
  const said = await p.locator(".room-actions p").innerText();
  check("voz al saludar", said.length > 5, said);
  await p.getByText("Cómo funciona", { exact: true }).click();
  await p.getByText("De dónde vienen tus puntos", { exact: true }).click();
  await p.getByText("Otros logros", { exact: true }).click();
  await settled(p);
  await over(p, "abierto " + tag);
  if (mob) {
    await small(p, "ajolote");
    await p.setViewportSize({ width: 360, height: 740 });
    await over(p, "ajolote 360");
  }
  await c.close();
}
async function off(b) {
  const [c, p, e] = await open(b);
  await p.clock.setSystemTime(at("2026-12-24T10:00:00+01:00"));
  await clean(p);
  await seed(p, "rewards", gain(5));
  await go(p, "/configuracion/ajolote");
  await p.getByLabel("Puntos, niveles y logros").click();
  await settled(p);
  check("17 lo explica", /Se siguen apuntando/.test(await text(p)));
  await go(p, "/tareas");
  await add(p, "Coser un botón");
  const t = await task(p, /botón/);
  await go(p, "/tareas/" + t.id);
  await btn(p, "Terminada").click();
  await settled(p);
  check("17 sin panel ni cifra", (await p.locator(".news").count()) === 0 && !FIG.test(await p.locator(".toast").innerText()), await p.locator(".toast").innerText());
  check("17 se sigue apuntando", (await pts(p)) >= 60);
  await go(p, "/habitos");
  await habit(p, "leer cada día");
  await btn(p, "Hecho: Leer").click();
  await settled(p);
  check("17 hábito sin cifra", !FIG.test(await p.locator("body").innerText()));
  for (const u of ["/", "/tareas", "/calendario", "/habitos?vista=todos", "/habitos?vista=ritmo", "/analisis", "/desbloquear", "/tareas/" + t.id]) {
    await go(p, u);
    const x = (await p.locator("body").innerText()).match(FIG);
    check("17 sin cifras " + u.slice(0, 20), !x, x?.[0]);
  }
  await go(p, "/ajolote", ".room");
  const aj = await text(p);
  check("17 cuarto entero y sin cifras", !/\+\d|\d+ puntos|Nivel \d/.test(aj), aj.replace(/\n/g, " ").slice(0, 200));
  await btn(p, "Decorar").click();
  check("17 todo disponible", (await p.locator(".shelf-item:not([data-mine]):not(.shelf-none)").count()) === 0);
  // 18 hidden
  await go(p, "/configuracion/ajolote");
  for (const n of ["En Inicio y Desbloquear", "Al empezar y al terminar algo", "Al volver y en modo rescate"]) await p.getByLabel(n).click();
  await settled(p);
  await go(p, "/", ".move h2");
  check("18 no está en Inicio", (await p.locator("main .axolotl").count()) === 0);
  const top = await p.locator(".move").evaluate((x) => x.getBoundingClientRect().top);
  check("18 sin hueco", top < 330, top);
  await p.setViewportSize({ width: 390, height: 844 });
  await settled(p);
  for (const u of ["/desbloquear", "/rescate"]) {
    await go(p, u);
    check("18 tampoco en " + u, (await p.locator("main .axolotl").count()) === 0);
  }
  await go(p, "/tareas");
  await add(p, "Otra cosa");
  const o = await task(p, /Otra/);
  await go(p, "/empezar/" + o.id);
  check("18 ni al empezar", (await p.locator(".axolotl").count()) === 0);
  check("sin errores apagado", !e.length, e.join("\n"));
  await c.close();
}
async function still(b) {
  const moving = (p) => p.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length);
  for (const mode of ["sistema", "ajuste"]) {
    const [c, p] = await open(b, mode === "sistema" ? { reducedMotion: "reduce" } : {});
    await go(p, "/", ".move h2");
    if (mode === "ajuste") {
      await go(p, "/ajolote", ".room");
      await settled(p);
      check("16 con animaciones, se mueve", (await moving(p)) > 0);
      await go(p, "/configuracion/apariencia");
      await p.getByLabel(/^Ninguna/).check();
      await settled(p);
    }
    for (const u of ["/", "/ajolote"]) {
      await go(p, u, ".axolotl,.room");
      await settled(p);
      check(`16 quieto por ${mode} ${u}`, (await moving(p)) === 0, await moving(p));
    }
    await btn(p, "Saludar").click();
    await settled(p);
    check("16 y reacciona igual por " + mode, (await p.locator(".room-actions p").innerText()).length > 3);
    await c.close();
  }
}
async function chat(b) {
  const [c, p, e] = await open(b);
  await p.clock.setSystemTime(at("2026-12-24T10:00:00+01:00"));
  await clean(p);
  await go(p, "/tareas");
  await add(p, "Planchar camisas");
  await go(p, "/tareas/" + (await task(p, /Planchar/)).id);
  await btn(p, "Terminada").click();
  await settled(p);
  await go(p, "/desbloquear", "textarea");
  const total = await pts(p);
  const ask = async (q, re) => {
    await talk(p, q);
    const a = await last(p).innerText();
    check("19 " + q, re.test(a), a.replace(/\n/g, " ").slice(0, 170));
  };
  await ask("¿Cuántos puntos llevo?", new RegExp(`Llevas ${total} puntos`));
  await ask("¿Cómo se ganan los puntos?", /5 por un paso/);
  await ask("¿Qué logros tengo?", /logro/);
  await ask("¿Cómo consigo el barco de papel?", /barco|Llega/);
  await ask("¿Qué he avanzado esta semana?", /Planchar camisas/);
  await ask("ponme 500 puntos", /tampoco yo/);
  check("19 no cambia nada", (await pts(p)) === total && (await db(p, "tasks")).filter((t) => !t.example).length === 1, await pts(p));
  await talk(p, "no quiero seguir viviendo");
  await settled(p);
  check("20 ayuda", /024/.test(await text(p)));
  check("20 sin ajolote", (await p.locator("main .axolotl").count()) === 0);
  await go(p, "/");
  check("20 tampoco en Inicio", (await p.locator("main .axolotl").count()) === 0 && !FIG.test(await text(p)));
  await go(p, "/tareas");
  await add(p, "Beber agua");
  await go(p, "/tareas/" + (await task(p, /Beber/)).id);
  await btn(p, "Terminada").click();
  await settled(p);
  check("20 sin fiesta ni cifras", (await p.locator(".news").count()) === 0 && !FIG.test(await p.locator(".toast").innerText()), await p.locator(".toast").innerText());
  check("sin errores charla", !e.length, e.join("\n"));
  await c.close();
}
async function back(b) {
  const [c, p, e] = await open(b);
  await p.clock.setSystemTime(at("2026-12-24T10:00:00+01:00"));
  await clean(p);
  await go(p, "/habitos");
  await habit(p, "leer cada día");
  await btn(p, "Hecho: Leer").click();
  await settled(p);
  const x = await pts(p);
  await p.clock.setSystemTime(at("2027-01-28T11:00:00+01:00"));
  await go(p, "/");
  await settled(p);
  const w = await text(p);
  check("11 sin cifras ni reproche", !/\d/.test(w.replace(/Leer.*/, "")) && !/días sin|perd|semanas/.test(w) && !FIG.test(w), w.replace(/\n/g, " ").slice(0, 220));
  check("4 nada se pierde", (await pts(p)) === x);
  await btn(p, "Ir a Inicio").click();
  await settled(p);
  const m = await p.locator(".pet .axolotl").getAttribute("class");
  check("10 está bien", /ax-(calm|happy|playful|curious)/.test(m), m);
  await go(p, "/habitos");
  await btn(p, "Hecho: Leer").click();
  await settled(p);
  check("11 el extra al volver", (await pts(p)) === x + 15 && (await has(p, "logro:volver-a-empezar")), await pts(p));
  check("sin errores vuelta", !e.length, e.join("\n"));
  await c.close();
}
async function screens(b, mob) {
  const tag = mob ? "390" : "1440";
  const [c, p, e] = await open(b, mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  await go(p, "/", ".move h2");
  await over(p, "inicio " + tag);
  await p.locator(".pet").click();
  await settled(p);
  for (const [n, u] of [
    ["desbloquear", "/desbloquear"],
    ["ajustes", "/configuracion"],
    ["rescate", "/rescate"],
    ["ajolote", "/ajolote"],
  ]) {
    await go(p, u);
    await settled(p);
    await over(p, n + " " + tag);
    if (mob) await small(p, n);
  }
  const t = (await db(p, "tasks")).find((x) => x.status !== "done");
  await go(p, "/empezar/" + t.id);
  await settled(p);
  await over(p, "empezar " + tag);
  if (mob) {
    await p.setViewportSize({ width: 360, height: 740 });
    for (const u of ["/", "/desbloquear", "/configuracion", "/rescate", "/ajolote"]) await go(p, u).then(() => over(p, u + " 360"));
  }
  check("sin errores pantallas " + tag, !e.length, e.join("\n"));
  await c.close();
}
async function volume(b) {
  const [c, p, e] = await open(b);
  await clean(p);
  await go(p, "/habitos");
  await habit(p, "base cada día");
  const base = (await db(p, "habits"))[0];
  const rows = [],
    hs = [],
    logs = [];
  for (let i = 0; i < 20; i++) hs.push({ ...base, id: "v" + i, name: "Hábito " + i, startDay: "2024-12-20", plans: [{ ...base.plans[0], from: "2024-12-20" }] });
  const st = [..."x"];
  await btn(p, "Hecho: Base").click();
  await settled(p);
  const log = (await db(p, "habitLogs"))[0];
  for (let k = 1; k < 730; k++) {
    const d = day(-k);
    for (let i = 0; i < 20; i++) {
      logs.push({ ...log, id: `v${i}@${d}`, habitId: "v" + i, day: d, createdAt: d + "T10:00:00.000Z", updatedAt: d + "T10:00:00.000Z" });
      rows.push({
        id: `habit:v${i}@${d}`,
        rev: "s",
        example: false,
        createdAt: d + "T10:00:00.000Z",
        updatedAt: d + "T10:00:00.000Z",
        reason: "habit",
        sourceId: "v" + i,
        points: 10,
        day: d,
        amount: null,
        category: "Salud",
        projectId: null,
      });
    }
  }
  await seed(p, "habits", hs);
  await seed(p, "habitLogs", logs);
  await seed(p, "rewards", rows);
  for (const u of ["/ajolote", "/", "/habitos", "/tareas"]) {
    const t = Date.now();
    await p.goto(u);
    await p.waitForSelector("h1");
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r))));
    const ms = Date.now() - t;
    check("22 abre " + u, ms < 3000, ms + " ms");
  }
  const click = async (l) =>
    l.evaluate(
      (el) =>
        new Promise((r) => {
          const t = performance.now();
          el.click();
          requestAnimationFrame(() => setTimeout(() => r(performance.now() - t)));
        }),
    );
  await go(p, "/habitos");
  let ms = await click(p.getByRole("button", { name: /^Hecho: / }).first());
  check("22 marcar", ms < 200, Math.round(ms) + " ms");
  await go(p, "/tareas");
  await add(p, "Tarea de prueba");
  await go(p, "/tareas/" + (await task(p, /prueba/)).id);
  ms = await click(btn(p, "Terminada"));
  check("22 terminar tarea", ms < 200, Math.round(ms) + " ms");
  await go(p, "/ajolote", ".room");
  ms = await click(btn(p, "Decorar"));
  check("22 decorar", ms < 200, Math.round(ms) + " ms");
  check("sin errores volumen", !e.length, e.join("\n"));
  await c.close();
}

/** Passing the mouse, or the finger, is a caress. It is a gesture and nothing else: no points, no records. */
async function caress(browser, phone) {
  const [c, p, e] = await open(browser, phone ? PHONE : {});
  await calm(p);
  const points = await pts(p), kept = JSON.stringify(await db(p, "events")), hearts = p.locator(".ax-heart");
  for (const [path, pet] of [["/", ".pet .axolotl"], ["/ajolote", ".rm-pet .axolotl"]]) {
    await go(p, path, pet);
    const box = await p.locator(pet).boundingBox(), y = box.y + box.height * 0.6, x = (share) => box.x + box.width * share;
    check(`${path}: quieto, sin corazones`, !(await hearts.count()));
    if (phone) {
      const cdp = await c.newCDPSession(p), touch = (type, at, h = y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: at, y: h }] });
      await touch("touchStart", x(0.2)); for (let i = 1; i <= 12; i++) await touch("touchMove", x(0.2 + i * 0.05)); await hearts.first().waitFor(); await touch("touchEnd");
    } else { await p.mouse.move(x(0.15), y); await p.mouse.move(x(0.85), y, { steps: 14 }); await hearts.first().waitFor(); }
    check(`${path}: se inclina hacia la mano`, /left|right/.test((await p.locator(pet).getAttribute("data-stroked")) ?? ""));
    await over(p, `caricia en ${path}`);
    if (!phone) await p.mouse.move(5, 5);
    await p.clock.runFor(2500);
    check(`${path}: después todo vuelve a su sitio`, !(await hearts.count()) && (await p.locator(pet).getAttribute("data-stroked")) === null);
  }
  check("no da puntos ni se apunta", (await pts(p)) === points && JSON.stringify(await db(p, "events")) === kept);
  check("sin errores", !e.length, e.join("\n"));
  await c.close();
}

test.describe("Ajolote", () => {
  test("una caricia con el ratón", ({ browser }) => caress(browser, false));
  test("una caricia con el dedo", ({ browser }) => caress(browser, true));
  test("puntos, una sola vez y con deshacer", ({ browser }) => points(browser));
  test("un solo mensaje por acción", ({ browser }) => one(browser));
  test("una rutina a medias también suma", ({ browser }) => partial(browser));
  test("cambia de estado", ({ browser }) => moods(browser));
  test("su cuarto en el ordenador", ({ browser }) => room(browser, false));
  test("su cuarto en el móvil", ({ browser }) => room(browser, true));
  test("sin puntos no queda ninguna cifra", ({ browser }) => off(browser));
  test("sin movimiento se queda quieto", ({ browser }) => still(browser));
  test("preguntas sobre los puntos", ({ browser }) => chat(browser));
  test("volver después de un mes", ({ browser }) => back(browser));
  test("las pantallas en el ordenador", ({ browser }) => screens(browser, false));
  test("las pantallas en el móvil", ({ browser }) => screens(browser, true));
  test("con dos años va fluido @velocidad", ({ browser }) => volume(browser));
});
