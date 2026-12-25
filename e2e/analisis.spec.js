import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { data } from "./data";
import { AI, TODAY, add, btn, check, clean, day, dayIn, db, go, last, me, open, over, seed, seedAll, settled, small, talk, task, text, totals, watch } from "./helpers";
const out = (name) => test.info().outputPath(name);

const madrid = dayIn;
const ready = async (b, o = {}, d = data()) => {
  const [c, p, e] = await open(b, o);
  await clean(p);
  if (d) await seedAll(p, d);
  return [c, p, e];
};
const expected = (d, from, to) => {
  const w = (x) => x >= from && x <= to;
  const st = d.tasks.flatMap((t) => t.microactions.filter((m) => m.doneAt).map((m) => madrid(m.doneAt)));
  return {
    tasks: d.tasks.filter((t) => t.completedAt && w(madrid(t.completedAt))).length,
    steps: st.filter(w).length,
    habits: d.habitLogs.filter((l) => l.state === "done" && w(l.day)).length,
    half: d.habitLogs.filter((l) => l.state === "partial" && w(l.day)).length,
  };
};
async function match(b) {
  const d = data();
  const [c, p, e] = await ready(b, {}, d);
  const x = expected(d, "2026-12-01", TODAY);
  await go(p, "/analisis?periodo=mes", ".totals");
  const t = await totals(p);
  check("1 pantalla = registros", t[0] === x.tasks && t[1] === x.steps && t[2] === x.habits, JSON.stringify([t, x]));
  check("11 a medias", (await text(p)).includes(`y ${x.half} a medias`));
  for (const [i, n] of [
    [0, "tareas"],
    [1, "pasos"],
    [2, "hábitos"],
    [3, "proyectos"],
  ]) {
    const b = p.locator("button.total").nth(i);
    await b.click();
    for (let k = 0; k < 3; k++) {
      const m = p.locator(".behind .text-button").first();
      if (await m.count()) await m.click();
    }
    const rows = await p.locator(".behind .records").first().locator("li").count();
    check("2 " + n + " enseña sus registros", rows === t[i], rows + " " + t[i]);
    await b.click();
  }
  const head = await p.locator(".headline").innerText();
  check("1 frase", head.includes(x.tasks + " tareas") && head.includes(x.steps + " pasos") && head.includes(x.habits + " veces"), head);
  await go(p, "/desbloquear", "textarea");
  await talk(p, "¿Cómo ha sido mi progreso este mes?");
  const a = await last(p).innerText();
  check("1 asistente dice lo mismo", a.includes(x.tasks + " tareas") && a.includes(x.steps + " pasos") && a.includes(x.habits + " veces"), a.replace(/\n/g, " ").slice(0, 200));
  await go(p, "/analisis/informe?periodo=mes", ".report");
  const save = async (n) => {
    const [f] = await Promise.all([p.waitForEvent("download"), btn(p, n).click()]);
    await f.saveAs(out(f.suggestedFilename()));
    return [f.suggestedFilename(), fs.readFileSync(out(f.suggestedFilename()), "utf8")];
  };
  const [n1, c1] = await save("CSV de avances"),
    [n2, c2] = await save("CSV por días");
  const rows = c1.trim().split("\r\n").slice(1),
    kinds = (k) => rows.filter((l) => l.includes(`;${k};Entero;`)).length;
  check("23 CSV de avances", kinds("Tarea") === x.tasks && kinds("Paso") === x.steps && kinds("Hábito") === x.habits && c1.charCodeAt(0) === 0xfeff && /á|é|í|ó|ú|ñ/.test(c1), n1);
  const days = c2
    .trim()
    .split("\r\n")
    .slice(1)
    .map((l) => l.split(";"));
  check("23 CSV por días", days.length === 24 && days.reduce((s, r) => s + Number(r[1]), 0) === x.tasks, n2);
  await p.pdf({ path: out("e6.pdf"), preferCSSPageSize: true, printBackground: true });
  const file = await getDocument({ url: out("e6.pdf"), verbosity: 0 }).promise, pages = [];
  for (let n = 1; n <= file.numPages; n++) pages.push((await (await file.getPage(n)).getTextContent()).items.map((item) => `${item.str}${item.hasEOL ? "\n" : ""}`).join(""));
  const pdf = pages.join("\n");
  check(
    "23 PDF leído",
    /Del 1 al 24 de diciembre/.test(pdf) && pdf.replace(/\s+/g, " ").includes(`${x.tasks} tareas`) && /Cómo se ha calculado/.test(pdf) && !/Imprimir o guardar|Desbloquear/.test(pdf),
    pdf.slice(0, 600),
  );
  await p.getByLabel(/Con los nombres/).click();
  await settled(p);
  const rep = await p.locator(".report").innerText();
  check("23 sin nombres", !/Mudanza|Leer|Estirar|cerámica/i.test(rep) && /Hábito 1/.test(rep));
  const [, c3] = await save("CSV de avances");
  check("23 CSV sin nombres", !/Mudanza|Leer|Estirar/.test(c3));
  check("sin errores cifras", !e.length, e.join("\n"));
  await c.close();
}
async function period(b) {
  const [c, p, e] = await ready(b);
  await go(p, "/analisis", ".totals");
  const m = await totals(p);
  await p.getByLabel("Periodo").selectOption("3-meses");
  await p.waitForURL("**periodo=3-meses**");
  await settled(p);
  const q = await totals(p);
  check("3 cambia todo", q[0] > m[0] && /Del 25 de septiembre/.test(await text(p)));
  await p.reload();
  await p.waitForSelector(".totals");
  await settled(p);
  check("3 sobrevive a recargar", (await totals(p)).join() === q.join());
  await p.locator(".views a", { hasText: "Tiempo" }).click();
  await p.waitForURL("**vista=tiempo**");
  check("3 sigue en otra vista", (await p.getByLabel("Periodo").inputValue()) === "3-meses");
  await p.goBack();
  await p.goBack();
  await settled(p);
  check("3 volver atrás", (await totals(p)).join() === m.join(), (await totals(p)).join());
  await go(p, "/analisis", ".totals");
  check("3 recuerda el último", (await p.getByLabel("Periodo").inputValue()) === "3-meses");
  await go(p, "/analisis?periodo=semana", ".totals");
  const cmp = await p.locator(".compared").innerText();
  check("4 cuatro días", /^¿Y antes\?\s+4 días frente a otros 4: del 21 al 24 de diciembre y del 14 al 17/.test(cmp), cmp.replace(/\n/g, " ").slice(0, 130));
  await go(p, "/analisis?periodo=6-meses", ".totals");
  check("4 sin datos no compara", (await p.locator(".compared").count()) === 0 && /No lo comparo/.test(await text(p)));
  await p.getByLabel("Periodo").selectOption("fechas");
  await p.waitForSelector("#desde");
  await p.locator("#desde").fill("2026-12-10");
  await settled(p);
  await p.locator("#hasta").fill("2026-12-12");
  await settled(p);
  check("3 fechas a mano", /Del 10 al 12 de diciembre/.test(await text(p)), p.url());
  await p.locator(".grain-tools label").first().count();
  check("sin errores periodo", !e.length, e.join("\n"));
  await c.close();
}
async function twice(b) {
  const [c, p, e] = await open(b);
  await clean(p);
  await go(p, "/tareas");
  await add(p, "Regar el ficus");
  const t = await task(p, /ficus/);
  const q = await c.newPage();
  watch(q, e);
  await go(q, "/tareas/" + t.id);
  await go(p, "/tareas/" + t.id);
  await btn(p, "Terminada").click();
  await settled(p);
  const o = btn(q, "Terminada");
  if (await o.count()) await o.click();
  await settled(q);
  const n = async () => {
    await go(p, "/analisis", ".totals");
    return (await totals(p))[0];
  };
  check("5 dos pestañas, una vez", (await n()) === 1);
  await go(p, "/tareas/" + t.id);
  await btn(p, "No está terminada").click();
  await settled(p);
  check("5 reabrir la quita", (await n().catch(() => 0)) === 0);
  await go(p, "/tareas/" + t.id);
  await btn(p, "Terminada").click();
  await settled(p);
  check("5 terminar otra vez, una", (await n()) === 1);
  const x = await task(p, /ficus/);
  await seed(p, "tasks", [{ ...x, status: "archived" }]);
  await go(p, "/tareas/" + x.id);
  await p
    .getByRole("button", { name: /^Eliminar «/ })
    .first()
    .click();
  await btn(p, "Eliminar para siempre").click();
  await settled(p);
  check("6 borrada", !(await db(p, "tasks")).some((y) => y.id === x.id));
  check("6 borrar guarda lo hecho, una vez", (await n()) === 1, await n());
  await p.locator("button.total").first().click();
  check("6 y pierde el nombre", /Algo que ya no tienes/.test(await text(p)) && !/ficus/.test(await text(p)));
  check("sin errores repetidos", !e.length, e.join("\n"));
  await c.close();
}
async function seen(b) {
  const [c, p, e] = await ready(b);
  await go(p, "/analisis?vista=observaciones", ".observation");
  const n = await p.locator(".observation").count();
  check("16 hay observaciones, seis como mucho", n >= 3 && n <= 6, n);
  const first = p.locator(".observation").first();
  const title = await first.locator("h3").innerText();
  await btn(first, "Guardar").click();
  await settled(p);
  check("17 guardada", (await p.locator(".observation.kept h3", { hasText: title }).count()) === 1);
  await p.reload();
  await p.waitForSelector(".kept");
  check("17 sobrevive", true);
  await btn(p.locator(".kept"), "Quitar").click();
  await settled(p);
  const day = p.locator(".observation", { hasText: "Sueles avanzar" });
  check("17 está el momento del día", (await day.count()) === 1);
  await btn(day, "No me interesa").click();
  await settled(p);
  check("17 se va", (await day.count()) === 0);
  await go(p, "/configuracion/asistente#memoria");
  check(
    "17 también de lo que recuerdo",
    !/avanzas? (más|mejor)[^.]*mañana/i.test(await p.locator("#memoria").innerText()),
    (await p.locator("#memoria").innerText()).replace(/\n/g, " ").slice(0, 300),
  );
  await go(p, "/analisis?vista=observaciones", ".observation");
  await p.getByText("Las que no te interesan", { exact: true }).click();
  await btn(p, "Volver a tenerla en cuenta").first().click();
  await settled(p);
  check("17 vuelve", (await day.count()) === 1);
  await go(p, "/configuracion/asistente#memoria");
  const no = p.locator("#memoria li", { hasText: /mañana/i }).getByRole("button", { name: /^(No|No lo uses|Olvidar)$/ });
  if (await no.count()) {
    await no.first().click();
    await settled(p);
    await go(p, "/analisis?vista=observaciones", ".observation");
    check("17 olvidarlo allí lo quita aquí", (await day.count()) === 0);
    await p.getByText("Las que no te interesan", { exact: true }).click();
    await btn(p, "Volver a tenerla en cuenta").first().click();
    await settled(p);
    check("17 y vuelve", (await day.count()) === 1);
  } else check("17 está en Ajustes", false);
  await go(p, "/configuracion/asistente#memoria");
  await p.getByLabel(/Fijarse en patrones/).click();
  await settled(p);
  await go(p, "/analisis?vista=observaciones");
  check("17 apagado", (await p.locator(".observation").count()) === 0 && /no me fije/.test(await text(p)));
  await go(p, "/configuracion/asistente#memoria");
  await p.getByLabel(/Fijarse en patrones/).click();
  await go(p, "/desbloquear", "textarea");
  await talk(p, "no quiero seguir viviendo");
  await go(p, "/analisis?vista=observaciones");
  check("22 en un mal momento, nada", (await p.locator(".observation").count()) === 0);
  check("22 el texto sigue siendo amable", !/undefined/.test(await text(p)));
  check("sin errores observaciones", !e.length, e.join("\n"));
  await c.close();
}
async function ask(b) {
  const Q = [
    "¿Cómo ha sido mi progreso este mes?",
    "¿Qué hábitos estoy manteniendo mejor?",
    "¿Qué tipo de tareas suelo posponer?",
    "¿En qué momento del día avanzo más?",
    "¿Estoy calculando bien el tiempo que necesito?",
    "¿Qué proyectos llevan más tiempo parados?",
    "¿Qué ha cambiado en mis rutinas en los últimos tres meses?",
    "¿Qué puedo aprender de mis estadísticas?",
    "¿Cómo puedo organizar mejor mi próxima semana?",
  ];
  await Promise.all(
    [true, false].map(async (full) => {
      const [c, p, e] = await ready(b, {}, full ? data() : null);
      await go(p, "/desbloquear", "textarea");
      const n0 = (await db(p, "tasks")).length;
      for (const q of Q) {
        await talk(p, q);
        const l = last(p),
          a = (await l.innerText()).replace(/\n/g, " ");
        const h = /próxima/.test(q) ? await l.getByRole("button").count() : await btn(l, "Ver los datos").count();
        check(`18 ${full ? "con" : "sin"} datos: ${q}`, full ? /\d/.test(a) && h > 0 : /no|aún/i.test(a) && !/NaN|undefined/.test(a), a.slice(0, 210));
      }
      check("18 no crea nada", (await db(p, "tasks")).length === n0);
      if (full) {
        await talk(p, Q[4]);
        await btn(last(p), "Ver los datos").click();
        await p.waitForURL("**/analisis**");
        check("18 abre la vista", true);
      }
      check("sin errores preguntas", !e.length, e.join("\n"));
      await c.close();
    }),
  );
}
async function points(b) {
  const [c, p, e] = await ready(b);
  await go(p, "/configuracion/ajolote");
  await p.getByLabel("Puntos, niveles y logros").click();
  await settled(p);
  for (const v of ["resumen", "tareas", "habitos", "tiempo", "observaciones"]) {
    await go(p, "/analisis?vista=" + v);
    check("22 sin puntos en " + v, !/\bpuntos\b|\bnivel \d|\blogro/i.test(await text(p)));
  }
  await go(p, "/analisis/informe", ".report");
  check("22 sin puntos en el informe", !/\bnivel \d|\blogro/i.test(await text(p)));
  check("sin errores puntos", !e.length, e.join("\n"));
  await c.close();
}
async function treat(b) {
  const d = data();
  d.habits[2].name = "Tomar la medicación";
  const [c, p, e] = await ready(b, {}, d);
  await go(p, "/analisis?vista=observaciones");
  check("21 sin observaciones", !/medicación/.test(await text(p)));
  await go(p, "/analisis?vista=habitos&periodo=3-meses");
  check("21 solo recuento", !/Elegiste cada día/.test(await text(p)));
  await go(p, "/analisis/informe", ".report");
  check("21 fuera del informe", !/medicación/i.test(await p.locator(".report").innerText()));
  await p.getByLabel(/Incluir medicación/).click();
  await settled(p);
  check("21 si la persona quiere, sí", /medicación/i.test(await p.locator(".report").innerText()));
  check("sin errores tratamientos", !e.length, e.join("\n"));
  await c.close();
}
async function keys(b) {
  const [c, p, e] = await ready(b);
  await go(p, "/analisis?periodo=mes", ".totals");
  const stops = await p.locator('.chart [tabindex="0"]').count();
  check("24 una parada por gráfico", stops === 1, stops);
  await p.locator('.chart [tabindex="0"]').focus();
  const r = () => p.locator(".readout").first().innerText();
  const a = await r();
  await p.keyboard.press("ArrowRight");
  const x = await r();
  await p.keyboard.press("End");
  const z = await r();
  check("24 flechas", a !== x && x !== z && /24 de diciembre/.test(z), z);
  await p.keyboard.press("Escape");
  const figs = async () =>
    p.evaluate(() =>
      [...document.querySelectorAll(".figure")].filter((f) => f.querySelector(".chart svg,.bars,.whole,.months") && !f.querySelector("table")).map((f) => f.querySelector("h2").textContent),
    );
  for (const v of ["resumen", "tareas", "habitos", "tiempo"]) {
    await go(p, `/analisis?vista=${v}&periodo=3-meses`);
    await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    await settled(p);
    const f = (await figs()).filter((t) => !/frecuencia/.test(t));
    check("24 cada gráfico con tabla: " + v, !f.length, f.join());
  }
  await go(p, "/analisis?vista=tiempo&periodo=mes");
  await p.locator('.month-days [tabindex="0"]').focus();
  await p.keyboard.press("ArrowUp");
  await p.keyboard.press("Enter");
  await settled(p);
  check("24 calendario", /17 de diciembre/.test(await p.locator(".day-detail").innerText()));
  const names = await p.evaluate(() => [...document.querySelectorAll(".month-days button")].every((x) => x.getAttribute("aria-label")));
  check("24 días con nombre", names);
  check("sin errores teclado", !e.length, e.join("\n"));
  await c.close();
}
async function widths(b) {
  const [c, p, e] = await ready(b, { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  for (const v of ["resumen", "tareas", "habitos", "tiempo", "observaciones"])
    for (const q of ["mes", "ano"]) {
      await go(p, `/analisis?vista=${v}&periodo=${q}`);
      await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
      await settled(p);
      await over(p, `${v} ${q} 360`);
      if (q === "mes") await small(p, v);
    }
  await go(p, "/analisis/informe", ".report");
  await over(p, "informe 360");
  await small(p, "informe");
  await go(p, "/analisis?periodo=mes", ".totals");
  await p.locator(".chart svg g[role=img]").nth(15).tap();
  await settled(p);
  check("24 al tocar se lee", /16 de diciembre/.test(await p.locator(".readout").first().innerText()));
  check("sin errores móvil", !e.length, e.join("\n"));
  await c.close();
}
async function empty(b) {
  const [c, p, e] = await ready(b, {}, null);
  for (const v of ["resumen", "tareas", "habitos", "tiempo", "observaciones"]) {
    await go(p, "/analisis?vista=" + v);
    const t = await text(p);
    check("20 vacío " + v, !/NaN|undefined|0 tareas/.test(t) && t.length > 120);
  }
  await go(p, "/analisis/informe", ".report");
  check("20 informe vacío", !/NaN|undefined/.test(await text(p)));
  const d = data();
  for (const k of ["tasks", "habitLogs", "events", "routineLogs"]) d[k] = d[k].filter((x) => (x.day || x.createdAt) < "2026-12-10");
  d.tasks = d.tasks.filter((t) => !t.completedAt || t.completedAt < "2026-12-15").map((t) => ({ ...t, microactions: t.microactions.filter((m) => !m.doneAt || m.doneAt < "2026-12-15") }));
  await seedAll(p, d);
  for (const v of ["resumen", "tareas", "habitos", "tiempo", "observaciones"]) {
    await go(p, `/analisis?vista=${v}&periodo=semana`);
    const t = await text(p);
    check("20 semana sin nada: " + v, !/NaN|undefined|Infinity/.test(t) && t.length > 120, t.replace(/\n/g, " ").slice(100, 330));
  }
  check("sin errores vacío", !e.length, e.join("\n"));
  await c.close();
}
async function volume(b) {
  const [c, p, e] = await ready(b, {}, data(TODAY, 729, true));
  const n = (await db(p, "tasks")).length;
  for (const [v, q] of [
    ["resumen", "ano"],
    ["tareas", "ano"],
    ["habitos", "ano"],
    ["tiempo", "ano"],
    ["observaciones", "3-meses"],
  ]) {
    await go(p, "/analisis?vista=resumen&periodo=semana", ".totals");
    const ms = await p.evaluate(
      async ([v, q]) => {
        const t = performance.now();
        if (v === "resumen") {
          const s = document.querySelector("#periodo");
          const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
          set.call(s, q);
          s.dispatchEvent(new Event("change", { bubbles: true }));
        } else [...document.querySelectorAll(".views a")].find((a) => a.href.includes("vista=" + v)).click();
        const was = location.href;
        for (let i = 0; i < 300; i++) {
          await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
          if (
            document.querySelector(".views [aria-current]") &&
            (v === "resumen" ? document.querySelector("#periodo").value === q && /ano/.test(location.href) : document.querySelector(".views [aria-current]").href.includes("vista=" + v))
          )
            break;
        }
        return performance.now() - t;
      },
      [v, q],
    );
    check(`26 ${v}, ${n} tareas`, ms < 1000, Math.round(ms) + " ms");
  }
  await go(p, "/habitos");
  const ms = await p
    .locator(".habit-button")
    .first()
    .evaluate(
      (el) =>
        new Promise((r) => {
          const t = performance.now();
          el.click();
          requestAnimationFrame(() => setTimeout(() => r(performance.now() - t)));
        }),
    );
  check("26 marcar", ms < 200, Math.round(ms) + " ms");
  check("sin errores volumen", !e.length, e.join("\n"));
  await c.close();
}
async function ai(b) {
  const [c, p, e] = await ready(b, { baseURL: AI });
  await go(p, "/desbloquear", "textarea");
  await talk(p, "MANTENGO");
  await settled(p);
  const off = await last(p).innerText();
  check("18 apagado, la IA no comenta", !/Quizá te sirva empezar/.test(off));
  await go(p, "/configuracion/asistente#comentarios");
  check("18 lo explica", /recibe los totales de esa respuesta, sin nombres/.test(await text(p)));
  await p.locator("#comentarios input").click();
  await settled(p);
  await go(p, "/desbloquear", "textarea");
  const sent = [];
  p.on("request", (r) => {
    if (r.url().includes("/api/assistant")) {
      const x = r.postData() || "";
      if (x.includes('"comment"')) sent.push(x);
    }
  });
  await talk(p, "MANTENGO");
  await settled(p);
  const l = await last(p).innerText();
  check("18 comentario debajo", /Quizá te sirva empezar por lo que ya te sale\./.test(l), l.replace(/\n/g, " ").slice(0, 230));
  check("18 sin nombres ni registros", sent.length === 1 && !/Leer|Estirar|Mudanza|agua/.test(sent[0]), sent[0]);
  await talk(p, "PROGRESO");
  await settled(p);
  const m = await last(p).innerText();
  check("18 una cifra inventada no sale", !/987|doble/.test(m) && /tareas/.test(m) && sent.length === 2, m.replace(/\n/g, " ").slice(0, 200));
  check("sin errores IA", !e.length, e.join("\n"));
  await c.close();
}

test.describe("Analisis", () => {
  test("cada cifra es la de los registros", ({ browser }) => match(browser));
  test("cambiar el periodo", ({ browser }) => period(browser));
  test("terminar dos veces cuenta una", ({ browser }) => twice(browser));
  test("observaciones", ({ browser }) => seen(browser));
  test("preguntas al asistente", ({ browser }) => ask(browser));
  test("sin puntos", ({ browser }) => points(browser));
  test("tratamientos", ({ browser }) => treat(browser));
  test("gráficos con el teclado", ({ browser }) => keys(browser));
  test("a 360 px", ({ browser }) => widths(browser));
  test("sin datos", ({ browser }) => empty(browser));
  test("con dos años va fluido @velocidad", ({ browser }) => volume(browser));
  test("comentario de la IA", ({ browser }) => ai(browser));
});
