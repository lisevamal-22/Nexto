import { test } from "@playwright/test";
import { btn, check, copyOf, db, go, habit, last, me, open, pts, settled, talk, text, totals, useProfile } from "./helpers";
const out = (name) => test.info().outputPath(name);

const PAGES = [
  "/",
  "/desbloquear",
  "/tareas",
  "/tareas?vista=todas",
  "/tareas?vista=proyectos",
  "/calendario?vista=dia",
  "/calendario?vista=semana",
  "/calendario?vista=mes",
  "/habitos",
  "/habitos?vista=ritmo",
  "/analisis",
  "/analisis?vista=tareas",
  "/analisis?vista=tiempo",
  "/analisis?vista=observaciones",
  "/ajolote",
  "/avisos",
  "/repaso?de=dia",
  "/repaso?de=semana",
  "/configuracion",
  "/configuracion/sobre-ti",
  "/configuracion/tiempo",
  "/configuracion/asistente",
  "/configuracion/habitos",
  "/configuracion/avisos",
  "/configuracion/ajolote",
  "/configuracion/apariencia",
  "/configuracion/datos",
  "/rescate",
];
async function desde1(b) {
  const [c, p, e] = await open(b);
  const o = await useProfile(p, 1);
  const errs = e;
  const old = [o.tasks, o.notes, o.messages.map((m) => m.id)];
  {
    await p.goto("/desbloquear");
    await p.waitForSelector(".thread");
    await settled(p);
    const now = [await db(p, "tasks"), await db(p, "notes"), (await db(p, "messages")).map((m) => m.id)];
    const bls = await db(p, "blocks");
    const bad = [];
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    for (const x of old[0]) {
      const y = now[0].find((t) => t.id === x.id);
      if (!y) {
        bad.push(x.title + " falta");
        continue;
      }
      for (const k of ["rev", "createdAt", "example", "title", "category", "projectId", "estimateMin", "actualMin", "energy", "startDifficulty", "postponedUntil", "completedAt"])
        if (k in x && !same(x[k], y[k])) bad.push(x.title + "." + k + " " + JSON.stringify(x[k]) + "->" + JSON.stringify(y[k]));
      if (x.microactions && !(y.microactions.length === x.microactions.length && x.microactions.every((m, i) => Object.keys(m).every((k) => same(m[k], y.microactions[i][k])))))
        bad.push(x.title + " pasos");
      if (x.status === "open" ? !["todo", "doing"].includes(y.status) : x.status === "done" ? y.status !== "done" : y.status !== "archived")
        bad.push(x.title + " estado " + x.status + "->" + y.status);
      if (x.time ? !bls.some((b) => b.taskId === x.id && b.day === x.deadline && b.start === x.time) : x.deadline !== y.deadline) bad.push(x.title + " fecha " + x.deadline + " " + x.time);
    }
    for (const x of old[1]) {
      const y = now[1].find((n) => n.id === x.id);
      if (!y || Object.keys(x).some((k) => !same(x[k], y[k]))) bad.push("nota " + x.id);
    }
    if (!old[2].every((x) => now[2].includes(x))) bad.push("mensajes");
    check("14 datos de fase 1 conservados", old[0].length > 0 && !bad.length, bad.join(" ; ") || old.map((x) => x.length).join("/"));
    await talk(p, "Ya he llamado al dentista");
    check(
      "14 se pueden usar",
      (await db(p, "tasks")).some((t) => /dentista/i.test(t.title) && t.status === "done"),
      await last(p).locator(".reply").innerText(),
    );
    check("sin errores legado", !errs.length, errs.join("\n"));
  }
  await c.close();
}
async function desde2(b) {
  const [c, p, e] = await open(b);
  const o = await useProfile(p, 2);
  {
    await go(p, "/");
    const t = await db(p, "tasks"),
      bl = await db(p, "blocks");
    check("16 mismas tareas", t.length === o.tasks.length && o.tasks.every((x) => t.some((y) => y.id === x.id && y.title === x.title && y.createdAt === x.createdAt)));
    const ap = o.tasks.filter((x) => x.time);
    check(
      "16 citas en su día y hora",
      ap.length > 1 &&
        ap.every((x) => bl.some((y) => y.taskId === x.id && y.day === x.deadline && y.start === x.time) && t.find((y) => y.id === x.id).appointment && t.find((y) => y.id === x.id).deadline === null),
      ap.length,
    );
    check(
      "16 límites iguales",
      o.tasks.filter((x) => x.deadline && !x.time).every((x) => t.find((y) => y.id === x.id).deadline === x.deadline),
    );
    check(
      "16 estados",
      o.tasks.filter((x) => x.status === "open").every((x) => t.find((y) => y.id === x.id).status === (x.microactions.some((m) => m.doneAt) ? "doing" : "todo")),
    );
    check(
      "16 dependencias en lista",
      o.tasks.filter((x) => x.dependsOn).every((x) => t.find((y) => y.id === x.id).dependsOn[0].taskId === x.dependsOn.taskId),
    );
    check("16 conversación y eventos", (await db(p, "messages")).length === o.messages.length && (await db(p, "events")).length >= o.events.length);
    await go(p, "/configuracion/datos#registro");
    const u = p.locator(".log").getByRole("button", { name: "Deshacer" }).first();
    await u.click();
    await settled(p);
    check("16 deshacer lo de antes", /como estaba antes/.test(await p.locator(".toast").innerText()));
    for (const x of ["/tareas", "/calendario", "/desbloquear", "/tareas?vista=todas"]) await go(p, x, x === "/desbloquear" ? "textarea" : "h1");
    check("sin errores migración", !e.length, e.join("\n"));
  }
  await c.close();
}
async function desde3(b) {
  const [c, p, e] = await open(b);
  const o = await useProfile(p, 3);
  const stores = ["tasks", "projects", "messages", "events", "blocks", "notes", "memories", "preferences", "changeLog"];
  {
    await go(p, "/");
    await settled(p);
    for (const s of stores) {
      const n = await db(p, s);
      check(
        "21 migración " + s,
        o[s].every((x) => {
          const y = n.find((z) => z.id === x.id);
          return y && (s === "preferences" ? y.tone === x.tone : JSON.stringify(y) === JSON.stringify(x));
        }),
        o[s].length,
      );
    }
    check("21 sin hábitos inventados", (await db(p, "habits")).length === 0);
    await go(p, "/habitos");
    await habit(p, "leer cada día");
    await btn(p, "Hecho: Leer").click();
    await settled(p);
    check("21 funciona después", (await pts(p)) === 10);
    await go(p, "/configuracion/datos");
    await p.locator("input[type=file]").setInputFiles(copyOf(3));
    await btn(p, "Cambiar mis datos").click();
    await settled(p);
    check("21 copia de la versión 3", (await db(p, "habits")).length === 0 && (await db(p, "tasks")).length === o.tasks.length);
    check("sin errores migración", !e.length, e.join("\n"));
  }
  await c.close();
}
async function desde4(b) {
  const [c, p, e] = await open(b);
  const o = await useProfile(p, 4);
  const stores = ["tasks", "projects", "messages", "events", "blocks", "notes", "memories", "habits", "habitLogs", "routines", "routineLogs", "rewards"];
  {
    await go(p, "/");
    await settled(p);
    const sorted = (v) =>
      Array.isArray(v)
        ? v.map(sorted)
        : v && typeof v === "object"
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, sorted(v[k])]),
            )
          : v;
    const strip = ({ rev, ...x }) => JSON.stringify(sorted(x));
    for (const s of stores) {
      const n = await db(p, s);
      check(
        "21 migración " + s,
        o[s].every((x) => {
          const y = n.find((z) => z.id === x.id);
          return y && Object.keys(x).every((k) => k === "rev" || JSON.stringify(y[k]) === JSON.stringify(x[k]));
        }),
        o[s].length,
      );
    }
    const sum = await pts(p);
    check("9 lo anterior cuenta", sum === 30, sum);
    check("9 un mensaje", /también cuenta: está en Ajolote/.test(await p.locator(".toast").innerText()) && (await p.locator(".news").count()) === 0);
    await p.reload();
    await p.waitForSelector("h1");
    await settled(p);
    check("9 solo una vez", (await pts(p)) === sum && (await p.locator(".toast").count()) === 0);
    await go(p, "/ajolote", ".room");
    await go(p, "/configuracion/datos");
    const [d] = await Promise.all([p.waitForEvent("download"), btn(p, "Descargar una copia").click()]);
    const g = out("copia5.json");
    await d.saveAs(g);
    const all = async () => {
      const r = {};
      for (const s of [...stores, "room"]) r[s] = (await db(p, s)).map(strip).sort();
      return JSON.stringify(r);
    };
    const a = await all();
    await p.locator("input[type=file]").setInputFiles(g);
    await btn(p, "Cambiar mis datos").click();
    await settled(p);
    check("21 copia ida y vuelta", (await all()) === a);
    await p.locator("input[type=file]").setInputFiles(copyOf(4));
    await btn(p, "Cambiar mis datos").click();
    await settled(p);
    check("21 copia de la versión 4", (await pts(p)) === 30, await pts(p));
    check("sin errores migración", !e.length, e.join("\n"));
  }
  await c.close();
}
async function desde5(b) {
  const [c, p, e] = await open(b);
  const o = await useProfile(p, 5);
  const stores = ["tasks", "projects", "messages", "events", "blocks", "notes", "memories", "habits", "habitLogs", "routines", "routineLogs", "rewards", "room"];
  {
    await go(p, "/");
    await settled(p);
    const sorted = (v) =>
      Array.isArray(v)
        ? v.map(sorted)
        : v && typeof v === "object"
          ? Object.fromEntries(
              Object.keys(v)
                .sort()
                .map((k) => [k, sorted(v[k])]),
            )
          : v;
    const strip = ({ rev, ...x }) => JSON.stringify(sorted(x));
    for (const s of stores) {
      const n = await db(p, s);
      const m = new Map(n.map((x) => [x.id, x]));
      check("25 migración " + s, n.length >= o[s].length && o[s].every((x) => m.get(x.id) && strip(m.get(x.id)) === strip(x)), o[s].length);
    }
    await go(p, "/analisis?periodo=mes", ".totals");
    const t = await totals(p);
    await p.reload();
    await p.waitForSelector(".totals");
    await settled(p);
    check("25 cifras tras recargar", t[0] > 10 && (await totals(p)).join() === t.join(), t.join());
    await go(p, "/analisis?vista=tareas&periodo=3-meses");
    await p.getByText("Más detalle", { exact: true }).click();
    check("13 lo antiguo, de origen desconocido", /no consta quién/.test(await text(p)));
    await go(p, "/analisis?vista=observaciones", ".observation");
    await btn(p.locator(".observation").first(), "Guardar").click();
    await settled(p);
    await go(p, "/configuracion/datos");
    const [d] = await Promise.all([p.waitForEvent("download"), btn(p, "Descargar una copia").click()]);
    const g = out("copia6.json");
    await d.saveAs(g);
    const all = async () => {
      const r = {};
      for (const s of [...stores, "insights"]) r[s] = (await db(p, s)).map(strip).sort();
      return JSON.stringify(r);
    };
    const a = await all();
    for (const [n, file] of [
      ["25 copia ida y vuelta", g],
      ["25 copia de la versión 5", copyOf(5)],
    ]) {
      await p.locator("input[type=file]").setInputFiles(file);
      await btn(p, "Cambiar mis datos").click();
      await settled(p);
      if (n.includes("ida")) check(n, (await all()) === a);
      else {
        await go(p, "/analisis?periodo=mes", ".totals");
        check(n, (await totals(p)).join() === t.join());
      }
    }
    check("sin errores migración", !e.length, e.join("\n"));
  }
  await c.close();
}
async function desde6(b) {
  const [c, p, e] = await open(b);
  const old = await useProfile(p, 6),
    f = [];
  await go(p, "/", ".move h2");
  for (const s in old) {
    if (s === "preferences" || s === "changeLog") continue;
    const strip = (l) => JSON.stringify(l.map(({ rev, ...x }) => x).sort((a, b) => (a.id < b.id ? -1 : 1)));
    if (strip(old[s]) !== strip(await db(p, s))) f.push(s);
  }
  check("31 nada se pierde ni cambia", !f.length, f);
  const m = await me(p),
    o = old.preferences[0];
  check("31 lo elegido sigue", m.dayStart === o.dayStart && m.tone === o.tone && m.points === o.points, JSON.stringify([m.dayStart, o.dayStart]));
  const h = await text(p);
  check("1 Inicio como siempre", /Siguiente paso/.test(h) && /Hoy tienes/.test(h) && /Ya has avanzado en/.test(h) && !/ajustamos/.test(h));
  check("1 los avisos nuevos se explican", /también te avisa ahora/.test(h));
  await btn(p, "Vale").click();
  await settled(p);
  await p.reload();
  await p.waitForSelector(".move h2");
  await settled(p);
  check("1 una sola vez", (await p.locator(".home-note").count()) === 0, await text(p));
  for (const u of PAGES) await go(p, u);
  check("sin errores migración", !e.length, e.join("\n"));
  for (const v of [3, 4, 5, 6]) {
    const copy = copyOf(v);
    await go(p, "/configuracion/datos");
    await p.locator("input[type=file]").setInputFiles(copy);
    await btn(p, "Cambiar mis datos").click();
    await settled(p);
    const d = JSON.parse(copy.buffer.toString());
    check("31 copia versión " + d.version, (await db(p, "tasks")).length === Object.keys(d.data.tasks).length && (await db(p, "tasks")).length > 0);
  }
  await c.close();
}

test.describe("Migraciones", () => {
  test("datos de la fase 1", ({ browser }) => desde1(browser));
  test("datos de la fase 2", ({ browser }) => desde2(browser));
  test("datos de la fase 3", ({ browser }) => desde3(browser));
  test("datos de la fase 4", ({ browser }) => desde4(browser));
  test("datos de la fase 5", ({ browser }) => desde5(browser));
  test("datos de la fase 6", ({ browser }) => desde6(browser));
});
