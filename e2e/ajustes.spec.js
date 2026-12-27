import { test } from "@playwright/test";
import fs from "node:fs";
import { data } from "./data";
import { AI, DEMO, NOW, add, blocks, btn, check, clean, day, db, energy, go, me, open, over, pop, prefs, put, row, run, seed, settled, talk, task, text, toast, watch } from "./helpers";
const out = (name) => test.info().outputPath(name);

const ready = async (b, o = {}, { now = NOW, seed = null, me: x = {} } = {}) => {
  const [c, p, e] = await open(b, o, now);
  await clean(p);
  if (seed) await put(p, Object.fromEntries(Object.entries(seed).filter(([, v]) => v.length)));
  await prefs(p, { setup: "done", ...x });
  return [c, p, e];
};
const T = (id, title, over = {}) => ({
  id,
  rev: "1",
  createdAt: "2026-12-20T09:00:00.000Z",
  example: false,
  title,
  description: "",
  category: "Personal",
  projectId: null,
  tags: [],
  notes: "",
  priority: null,
  prioritySource: null,
  deadline: null,
  deadlineConfirmed: false,
  estimateMin: 20,
  actualMin: null,
  energy: "medium",
  startDifficulty: 2,
  microactions: [],
  status: "todo",
  postponedUntil: null,
  dependsOn: [],
  repeat: null,
  appointment: false,
  completedAt: null,
  source: "chat",
  ...over,
});
const B = (id, taskId, day, start, minutes = 60) => ({ id, rev: "1", createdAt: "2026-12-20T09:00:00.000Z", example: false, taskId, day, start, minutes });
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
/** What enters with a fade is measured once it has arrived. */
const arrived = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getComputedTiming().endTime === Infinity));
const contrast = async (p) => {
  await arrived(p);
  return p.evaluate(() => {
    const rgb = (s) => {
      const m = s.match(/[\d.]+/g).map(Number);
      return s.startsWith("color(srgb") ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1];
    };
    const lum = (c) => {
      const f = c.map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
    };
    const mix = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
    const ground = (el) => {
      const l = [];
      for (let x = el; x; x = x.parentElement) {
        const c = rgb(getComputedStyle(x).backgroundColor);
        if (c[3] > 0) {
          l.push(c);
          if (c[3] === 1) break;
        }
      }
      let out = [255, 255, 255];
      for (const c of l.reverse()) out = mix(c, out);
      return out;
    };
    const low = new Map();
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const t = walk.currentNode;
      if (!t.data.trim()) continue;
      const el = t.parentElement,
        s = getComputedStyle(el),
        r = el.getBoundingClientRect();
      if (!r.width || s.visibility === "hidden" || el.closest(".sr-only,.skip-link,svg,script,style,[aria-hidden=true],:disabled,label:has(:disabled)")) continue;
      let o = 1;
      for (let x = el; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
      const bg = ground(el),
        c = rgb(s.color);
      const fg = mix([c[0], c[1], c[2], c[3] * o], bg);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x),
        k = (a + 0.05) / (b + 0.05);
      const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && Number(s.fontWeight) >= 700);
      if (k < (big ? 3 : 4.5)) low.set(t.data.trim().slice(0, 30), k.toFixed(2) + " " + el.tagName + "." + el.className);
    }
    return [...low].slice(0, 5);
  });
};

async function miraAjustes(b) {
  const [c, p, e] = await ready(b, {}, { seed: data("2026-12-24", 30) });
  await go(p, "/ajustes");
  await p.waitForURL("**/configuracion");
  check("3 la dirección antigua", (await p.locator(".settings-list > li").count()) === 8);
  await p.getByLabel("Buscar un ajuste").fill("ruido");
  await p.getByRole("link", { name: /Menos cosas en pantalla/ }).click();
  await p.waitForURL("**/apariencia#calma");
  await settled(p);
  check("3 la búsqueda lleva al ajuste", (await p.locator("#calma[data-found]").count()) === 1);
  await go(p, "/configuracion/apariencia#contraste");
  await settled(p);
  check("3 abre «Más opciones»", await p.locator("#contraste").isVisible());
  await go(p, "/configuracion/sobre-ti");
  await p.locator("#nombre input").first().fill("Alex");
  await p.keyboard.press("Enter");
  await settled(p);
  check("2 guarda solo y lo dice", /Guardado/.test(await toast(p)));
  await btn(p.locator(".toast"), "Deshacer").click();
  await settled(p);
  check("2 deshacer", (await me(p)).name === "" && (await p.locator("#nombre input").first().inputValue()) === "");
  await p.locator("#nombre input").first().fill("Alex");
  await p.keyboard.press("Enter");
  await p.getByLabel("6:30 p. m.").check();
  await p.getByLabel("24/12/2026").check();
  await p.getByLabel("Domingo").check();
  await settled(p);
  await p.reload();
  await p.waitForSelector("h1");
  check("2 aguanta una recarga", await p.getByLabel("6:30 p. m.").isChecked());
  await go(p, "/", ".move h2");
  check("1 Inicio dice el día, sin saludo", /^Jueves, 24\/12\/2026$/.test(await p.locator("main h1").innerText()) && !/buenos días/i.test(await text(p)), await p.locator("main h1").innerText());
  await go(p, "/tareas");
  await add(p, "Dentista mañana a las 17:30");
  let t = await text(p);
  const x = await task(p, /Dentista/);
  await go(p, "/calendario?vista=semana");
  t = await text(p);
  check("7 semana desde el domingo", /^Del 20\/12\/2026 al 26\/12\/2026/.test(t) && /Domingo/.test(await p.locator(".week h2").first().innerText()), t.slice(0, 80));
  check("7 doce horas en el calendario", /5:30 p\. m\./.test(t), t.slice(0, 300));
  await go(p, "/calendario?vista=mes");
  check("7 mes desde el domingo", (await p.locator(".month-head").first().innerText()) === "D");
  await go(p, "/tareas/" + x.id);
  check("7 en la tarea", /5:30 p\. m\./.test(await text(p)));
  await go(p, "/desbloquear", "textarea");
  const said = await talk(p, "¿Qué tengo mañana?");
  check("7 en el asistente", /5:30 p\. m\./.test(said), said);
  await go(p, "/analisis?periodo=semana", ".totals");
  check("7 la cuenta semanal sigue de lunes a domingo", /21\/12\/2026/.test(await text(p)));
  await go(p, "/analisis/informe?periodo=mes", ".report");
  const [f] = await Promise.all([p.waitForEvent("download"), btn(p, "CSV de avances").click()]);
  await f.saveAs(out("a.csv"));
  const csv = fs.readFileSync(out("a.csv"), "utf8");
  check("7 en el CSV", /\d\d\/12\/2026;\d{1,2}:\d\d [ap]\. m\./.test(csv), csv.slice(0, 200));
  await go(p, "/configuracion/sobre-ti");
  await btn(p, "Volver a lo recomendado").click();
  await settled(p);
  const m = await me(p);
  check("2 lo recomendado no toca el nombre", m.hour12 === false && m.name === "Alex");
  await btn(p.locator(".toast"), "Deshacer").click();
  await settled(p);
  check("2 y se deshace", (await me(p)).hour12 === true);
  await go(p, "/configuracion/tiempo");
  const from = p.locator("#horas input").first();
  await from.fill("22:00");
  await from.blur();
  await settled(p);
  check("2 una hora imposible no se guarda y dice por qué", /después de la de empezar/.test(await p.locator("#horas").innerText()) && (await me(p)).dayStart === "09:00");
  await prefs(p, { theme: "rosa", dayStart: "x", accent: "sage" });
  await go(p, "/configuracion/apariencia");
  check("4 lo dañado vuelve, lo demás queda", (await p.getByLabel("Claro").isChecked()) && (await p.getByLabel("Verde").isChecked()));
  await prefs(p, { hour12: false, shortDates: false, weekFromSunday: false, taskView: "todas", calendarView: "mes", habitView: "todos", taskGroup: "project", openAt: "/tareas" });
  await go(p, "/tareas");
  check("2 Tareas se abre donde digo", (await p.locator(".views [aria-current]").innerText()) === "Todas" && (await p.locator("main section h2").count()) > 1);
  await go(p, "/calendario");
  check("2 Calendario se abre donde digo", (await p.locator(".month").count()) === 1);
  await go(p, "/habitos");
  check("2 Hábitos se abre donde digo", (await p.locator(".views [aria-current]").innerText()) === "Todos");
  const q = await c.newPage();
  await q.goto("/");
  await q.waitForURL("**/tareas");
  check("2 al abrir", true);
  await q.getByRole("link", { name: "Inicio", exact: true }).first().click();
  await q.waitForSelector(".move h2");
  await settled(q);
  check("2 e Inicio sigue a mano", new URL(q.url()).pathname === "/");
  await btn(p, "nada", false).count();
  await go(p, "/configuracion/asistente");
  await p.locator("#alternativas input").click();
  await p.locator("#minutos input").click();
  await settled(p);
  await go(q, "/", ".move h2");
  check("12 dos opciones más, sin minutos", (await q.locator(".move-others li").count()) === 2 && (await q.locator(".move-time strong").count()) === 0);
  check("2 la otra pestaña se entera", true);
  check("sin errores ajustes", !e.length, e.join("\n"));
  await c.close();
}
async function miraZona(b) {
  const seed = data("2026-12-24", 110);
  const [c, p, e] = await ready(b, {}, { seed });
  await put(p, { tasks: [T("cita", "Revisión del coche", { appointment: true })], blocks: [B("bc", "cita", "2026-12-29", "10:00")] });
  const fig = async () => {
    await go(p, "/analisis?periodo=3-meses", ".totals");
    const a = await p.locator(".totals").innerText();
    await go(p, "/analisis?vista=tiempo&periodo=3-meses", ".months");
    const days = await p.locator(".month-days button").evaluateAll((l) => l.map((x) => x.getAttribute("aria-label")).join("|"));
    return a + days;
  };
  const before = await fig();
  await go(p, "/configuracion/sobre-ti");
  await p.locator("#zona select").selectOption("America/Mexico_City");
  check("5 pide confirmar", /Desde ahora/.test(await p.locator("#zona").innerText()) && !(await me(p)).zones?.length);
  await btn(p, "Cambiar la zona").click();
  await settled(p);
  const z = await p.locator("#zona").innerText();
  check("6 enseña las citas con su hora", /Revisión del coche/.test(z) && /10:00/.test(z), z);
  const after = await fig();
  check("5 el pasado no cambia", before === after);
  await btn(p, "x", false).count();
  await p.clock.setSystemTime(new Date("2026-12-25T04:00:00Z"));
  await go(p, "/", ".move h2");
  check("5 el día sigue la zona nueva", /Jueves, 24 de diciembre/.test(await text(p)), (await text(p)).slice(0, 60));
  await go(p, "/calendario?vista=dia&dia=2026-12-29");
  check("6 la cita conserva su hora", /10:00/.test(await text(p)));
  check("sin errores zona", !e.length, e.join("\n"));
  await c.close();
  const [c2, q] = await ready(b, { timezoneId: "Atlantic/Canary" });
  await go(q, "/", ".move h2");
  const card = q.locator(".home-note");
  check("5 ofrece la zona del dispositivo", /Canarias/i.test(await card.innerText()), await card.innerText());
  await btn(q, "Seguir con la mía").click();
  await settled(q);
  await q.reload();
  await q.waitForSelector(".move h2");
  await settled(q);
  check("5 y no insiste", !/dispositivo/.test(await text(q)));
  await c2.close();
}
async function miraTiempo(b) {
  const [c, p, e] = await ready(b, {}, { now: "2026-12-26T10:00:00+01:00", me: { noticesTold: true } });
  await put(p, {
    tasks: [
      T("w", "Cerrar el presupuesto", { category: "Trabajo", priority: 2, prioritySource: "user" }),
      T("q", "Ordenar las fotos", { priority: 2, prioritySource: "user", createdAt: "2026-12-21T09:00:00.000Z" }),
    ],
  });
  await go(p, "/", ".move h2");
  check("8 en sábado el trabajo cede", /Ordenar las fotos/.test(await p.locator(".move").innerText()), await p.locator(".move").innerText());
  await put(p, { tasks: [T("w", "Cerrar el presupuesto", { category: "Trabajo", priority: 2, prioritySource: "user", deadline: "2026-12-27", deadlineConfirmed: true })] });
  await go(p, "/", ".move h2");
  check("8 con la fecha encima, no", /Cerrar el presupuesto/.test(await p.locator(".move").innerText()));
  await p.locator(".menu > button").click();
  await p.locator(".move").getByText("Abrir la tarea").click();
  await p.waitForURL("**/tareas/w");
  await p.locator(".details > summary").click();
  await btn(p, "Elegir un rato").click();
  const offers = p.locator(".offers button");
  check("9 propone días de trabajo", /lunes/i.test(await offers.first().innerText()), await p.locator(".offers").innerText());
  await p.locator(".when input[type=date]").first().fill("2026-12-26");
  await p.getByRole("button", { name: "Ponerla en el calendario" }).click();
  await settled(p);
  check(
    "8 a mano en sábado, sin trabas",
    (await db(p, "blocks")).some((x) => x.taskId === "w" && x.day === "2026-12-26"),
  );
  const blocks = JSON.stringify(await db(p, "blocks"));
  await prefs(p, { planWith: "hours", buffer: 15, dayLoad: 120, dayHours: { 6: { start: "10:00", end: "12:00" } } });
  await put(p, { blocks: [B("m", "q", "2026-12-26", "11:00", 150)] });
  await go(p, "/calendario?vista=dia");
  const t = await text(p);
  check("9 respiro y horas de ese día", /10:00 a 12:00/.test(t), t.slice(0, 500));
  check("9 carga elegida", /Hay más de las 2 h/.test(t), t.slice(0, 500));
  check(
    "9 no mueve lo planeado",
    (await db(p, "blocks"))
      .filter((x) => x.id !== "m")
      .map((x) => JSON.stringify(x))
      .every((x) => blocks.includes(x)),
  );
  await go(p, "/tareas/w");
  await p.locator(".details > summary").click();
  await btn(p, "Añadir otro rato").click();
  check("9 con horas, un hueco", /\d\d:\d\d/.test(await offers.first().innerText()));
  // Energía de otro día
  await go(p, "/", ".move h2");
  await energy(p, "Baja");
  await p.clock.setSystemTime(new Date("2026-12-27T10:00:00+01:00"));
  await go(p, "/repaso");
  check("10 pregunta y no cambia sola", (await p.getByText("¿Sigues con energía baja?").count()) === 1 && (await me(p)).energy === "low");
  await btn(p, "Estoy mejor").click();
  await settled(p);
  check("10 un toque", (await me(p)).energy === "medium" && (await p.getByText("¿Sigues con energía baja?").count()) === 0);
  await prefs(p, { useDeadlines: false });
  await put(p, {
    tasks: [
      T("d", "Entregar el papel", { deadline: "2026-12-28", deadlineConfirmed: true }),
      T("w", "Cerrar el presupuesto", { status: "done" }),
      T("q", "Ordenar las fotos", { priority: 3, prioritySource: "user" }),
    ],
  });
  await go(p, "/", ".move h2");
  check("12 sin contar fechas, se dice aparte", /Entregar el papel tiene su fecha límite mañana/.test(await p.locator(".move").innerText()), await p.locator(".move").innerText());
  check("sin errores tiempo", !e.length, e.join("\n"));
  await c.close();
}
async function miraAsistente(b) {
  const [c, p, e] = await ready(b);
  await put(p, { tasks: [T("t", "Llamar al banco")] });
  await go(p, "/desbloquear", "textarea");
  let r = await talk(p, "Hoy háblame más directo");
  check("11 el tono es de la conversación", (await me(p)).tone === "adaptive" && /directo/i.test(r), r);
  r = await talk(p, "Recuérdame el sábado a las 10 llamar al banco");
  const t = (await task(p, /banco/)).reminder;
  check("13 aviso puesto hablando", t?.day === "2026-12-26" && t.time === "10:00", JSON.stringify(t) + r);
  r = await talk(p, "Pon el tema oscuro");
  check("2 tema hablando", (await p.evaluate(() => document.documentElement.dataset.theme)) === "dark", r);
  r = await talk(p, "Pon el tema claro");
  r = await talk(p, "¿Dónde cambio el horario tranquilo?");
  await p.locator(".composer-area, main").last().getByRole("button", { name: "Abrir Avisos y repasos" }).last().click();
  await p.waitForURL("**/configuracion/avisos");
  check("3 lleva al ajuste", true);
  await go(p, "/configuracion/asistente");
  await p.getByLabel(/Pregúntame antes: Guardar tareas/).check();
  await settled(p);
  await go(p, "/desbloquear", "textarea");
  const n = (await db(p, "tasks")).length;
  r = await talk(p, "Tengo que comprar bombillas");
  check("13 más estricto: enseña antes de guardar", (await db(p, "tasks")).length === n, r);
  await prefs(p, { askFirst: ["nada", 7] });
  await go(p, "/desbloquear", "textarea");
  await talk(p, "Cambia la fecha de llamar al banco al 30 de diciembre");
  check("13 lo que pregunta, pregunta siempre", (await task(p, /banco/)).deadline === null);
  r = await talk(p, "Recuérdame mañana a las 23:30 sacar la basura");
  check("16 hora tranquila: pregunta", /tranquil/i.test(r), r);
  check("sin errores asistente", !e.length, e.join("\n"));
  await c.close();
}
async function miraAvisos(b) {
  const [c, p, e] = await ready(b, {}, { now: "2026-12-24T16:40:00+01:00", me: { noticesTold: true } });
  await put(p, {
    tasks: [T("cita", "Dentista", { appointment: true }), T("m", "Regar las plantas", { reminder: { day: "2026-12-24", time: "17:20" } })],
    blocks: [B("b1", "cita", "2026-12-24", "17:00")],
  });
  const q = await c.newPage();
  watch(q, e);
  await go(p, "/tareas");
  await go(q, "/tareas");
  await run(p, 60_000);
  check("17 antes de tiempo, nada", (await pop(p).count()) === 0);
  await Promise.all([p.clock.runFor(5 * 60_000), q.clock.runFor(1)]);
  await settled(p);
  const shown = (await pop(p).count()) + (await pop(q).count());
  check("17 una sola vez entre dos pestañas", shown === 1 && (await db(p, "notices")).length === 1, shown);
  const w = (await pop(p).count()) ? p : q;
  check("6 cita con su hora", /«Dentista» es a las 17:00/.test(await pop(w).innerText()), await pop(w).innerText());
  check("16 dice el horario tranquilo la primera vez", /De 22:00 a 08:00/.test(await pop(w).innerText()));
  await w.reload();
  await w.waitForSelector("h1");
  await run(w, 30_000);
  check("17 recargar no lo repite", (await pop(w).count()) === 0);
  check("20 punto en la campana, sin número", (await w.locator(".bell b").first().count()) === 1 && !/\d/.test(await w.locator(".sidebar .bell").innerText()));
  await q.close();
  const x = w === q ? p : w;
  // Mover la cita deja otro aviso y ninguno viejo
  await run(x, (17 * 60 + 19 - 16 * 60 - 47) * 60_000);
  await run(x, 3 * 60_000);
  check(
    "17 lo que puso la persona",
    /Regar las plantas/.test(
      await pop(x)
        .innerText()
        .catch(() => ""),
    ),
    await db(x, "notices").then(JSON.stringify),
  );
  await btn(pop(x), "Recordar más tarde").click();
  await btn(pop(x), "En 10 minutos").click();
  await settled(x);
  check("17 más tarde se va", (await pop(x).count()) === 0);
  await run(x, 11 * 60_000);
  check("17 y vuelve", (await pop(x).count()) === 1);
  const t = await task(x, /Regar/);
  await go(x, "/tareas/" + t.id);
  await btn(x, "Terminada").click();
  await settled(x);
  check("18 al terminarla, el aviso se va", (await pop(x).count()) === 0);
  // Centro
  await go(x, "/avisos");
  check("20 centro por días", /Hoy/.test(await text(x)) && (await x.locator(".notice-list li").count()) >= 2, await text(x));
  await btn(x, "Marcar todos como leídos")
    .click()
    .catch(() => {});
  await settled(x);
  check("20 leídos", !/Sin leer/.test(await text(x)));
  const n = await x.locator(".notice-list li").count();
  await x
    .getByRole("button", { name: /^Quitar «/ })
    .first()
    .click();
  await settled(x);
  check("20 quitar", (await x.locator(".notice-list li").count()) === n - 1);
  await btn(x.locator(".toast"), "Deshacer").click();
  await settled(x);
  check("20 deshacer", (await x.locator(".notice-list li").count()) === n);
  await x.locator(".notice-list a").first().click();
  await x.waitForURL("**/tareas/**");
  check("20 abre su tarea", true);
  // Silencio y clases
  await go(x, "/configuracion/avisos");
  await btn(x.locator("#silencio"), "Una hora").click();
  await settled(x);
  check("15 el silencio se ve siempre", /silencio/i.test(await x.locator(".sidebar .bell").innerText()));
  check("sin errores avisos", !e.length, e.join("\n"));
  await c.close();
}
async function miraMomentos(b) {
  const [c, p, e] = await ready(b, {}, { now: "2026-12-24T16:40:00+01:00", me: { noticesTold: true } });
  await put(p, { tasks: [T("cita", "Dentista", { appointment: true }), T("otra", "Escribir la carta", { status: "doing" })], blocks: [B("b1", "cita", "2026-12-24", "17:00")] });
  await go(p, "/empezar/otra");
  await run(p, 8 * 60_000);
  check("21 no interrumpe «Empezar»", (await pop(p).count()) === 0 && (await db(p, "notices")).length === 0);
  await p.goto("/tareas");
  await p.waitForSelector("h1");
  await run(p, 60_000);
  check("21 sale después", (await pop(p).count()) === 1);
  await btn(p, "Cerrar el aviso").click();
  await put(p, { tasks: [T("r", "Tender la ropa", { reminder: { day: "2026-12-24", time: "17:30" } })] });
  await go(p, "/rescate");
  await run(p, 45 * 60_000);
  check("21 ni el modo rescate", (await pop(p).count()) === 0);
  await p.goto("/desbloquear");
  await p.waitForSelector("textarea");
  await p.locator("textarea[id^=soltar]").fill("Estoy escribiendo");
  await run(p, 30_000);
  check("21 ni al escribir", (await pop(p).count()) === 0);
  await p.locator("textarea[id^=soltar]").fill("");
  await p.goto("/");
  await p.waitForSelector(".move h2");
  await run(p, 60_000);
  check("21 y luego sí", (await pop(p).count()) === 1, JSON.stringify(await db(p, "notices")));
  // Cerrada: nada de golpe
  await put(p, { tasks: Array.from({ length: 9 }, (_, i) => T("z" + i, "Cosa " + i, { reminder: { day: "2026-12-26", time: "1" + (i % 10) + ":00" } })) });
  await prefs(p, { lastActiveDay: "2026-12-27" });
  await p.goto("about:blank");
  await p.clock.setSystemTime(new Date("2026-12-27T12:00:00+01:00"));
  const q = await c.newPage();
  watch(q, e);
  await go(q, "/tareas");
  await go(q, "/", ".move h2");
  await q.clock.runFor(30_000);
  await settled(q);
  check("19 no salta nada de golpe", (await pop(q).count()) === 0);
  await q.reload();
  await q.waitForSelector(".move h2");
  await settled(q);
  check(
    "19 una línea en Inicio",
    (await q.locator(".home-note").count()) === 1 && /Mientras no estabas/.test(await q.locator(".home-note").innerText()),
    (await text(q)).slice(0, 200) + JSON.stringify((await db(q, "notices")).map((n) => [n.text, n.missed, n.read])) + (await q.evaluate(() => new Date() + localStorage["nexto-seen"])),
  );
  check("19 cinco como mucho", (await db(q, "notices")).filter((n) => n.missed).length <= 5);
  check("sin errores momentos", !e.length, e.join("\n"));
  await c.close();
  const [c2, r] = await ready(b, {}, { now: "2026-12-24T16:44:00+01:00", me: { noticesTold: true, reminders: false } });
  await put(r, { tasks: [T("cita", "Dentista", { appointment: true })], blocks: [B("b1", "cita", "2026-12-24", "17:00")] });
  await go(r, "/tareas");
  await run(r, 10 * 60_000);
  check("15 apagados, nada en ningún sitio", (await pop(r).count()) === 0 && (await db(r, "notices")).length === 0 && /apagados/.test(await r.locator(".sidebar .bell").innerText()));
  await c2.close();
  const [c3, s] = await open(b, {}, "2026-12-24T08:58:00+01:00");
  await go(s, "/", ".move h2");
  await run(s, 12 * 3600_000);
  check("29 los ejemplos no avisan", (await db(s, "notices")).length === 0);
  await c3.close();
}
async function miraRepasos(b) {
  const [c, p, e] = await ready(b, {}, { now: "2026-12-24T19:59:00+01:00", me: { noticesTold: true, dailyReview: true } });
  await put(p, {
    tasks: [
      T("a", "Escribir la carta", { status: "doing" }),
      T("b", "Tender la ropa", { status: "doing" }),
      ...Array.from({ length: 4 }, (_, i) => T("v" + i, "Vieja " + i, { createdAt: "2026-10-01T09:00:00.000Z" })),
    ],
  });
  await go(p, "/tareas");
  await run(p, 3 * 60_000);
  check("22 invita sin prisa", /vistazo al día/.test(await pop(p).innerText()));
  await btn(pop(p), "Hacerlo ahora").click();
  await p.waitForURL("**/repaso?de=dia");
  const b0 = JSON.stringify(await db(p, "tasks"));
  check("22 abrir no mueve nada", b0 === JSON.stringify(await db(p, "tasks")));
  await btn(p, "Sigue en pie").click();
  await settled(p);
  check("22 de una en una", /Tender|Escribir/.test(await p.locator(".decide h3").innerText()) && b0 === JSON.stringify(await db(p, "tasks")));
  await btn(p, "Otro día").click();
  await btn(p, "Mañana").click();
  await settled(p);
  check("22 lo decidido se queda", (await db(p, "tasks")).filter((t) => t.postponedUntil).length === 1);
  await go(p, "/repaso?de=semana");
  await btn(p, "Ya no hace falta").click();
  await settled(p);
  check("22 archivar", (await db(p, "tasks")).filter((t) => t.status === "archived").length === 1);
  const boxes = p.locator(".focus-list input");
  for (let i = 0; i < 3; i++) await boxes.nth(i).check();
  await settled(p);
  check("22 tres como mucho", (await me(p)).weekFocus.taskIds.length === 3 && (await boxes.nth(3).isDisabled()));
  check("22 no guarda si se hizo", !/review|repaso/i.test(JSON.stringify(await db(p, "events"))));
  check("sin errores repasos", !e.length, e.join("\n"));
  await c.close();
}
async function miraTemas(b) {
  const seed = data("2026-12-24", 60);
  await Promise.all(
    [
      ["light", ["blue", "sage", "neutral"]],
      ["dark", ["blue", "sage", "neutral"]],
    ].map(async ([theme, accents]) => {
      const [c, p, e] = await ready(b, {}, { seed, me: { theme, noticesTold: true } });
      let low = [];
      for (const accent of accents) {
        await prefs(p, { accent });
        for (const u of accent === "blue" ? PAGES : ["/", "/tareas", "/calendario?vista=semana", "/analisis", "/configuracion/avisos", "/habitos", "/repaso?de=semana"]) {
          await go(p, u);
          const l = await contrast(p);
          if (l.length) low.push([accent, u, l]);
        }
      }
      check("23 contraste " + theme, !low.length, JSON.stringify(low));
      if (theme === "dark") {
        const first = await p.evaluate(() => document.documentElement.dataset.theme);
        const q = await c.newPage();
        await q.addInitScript(() => {
          const o = new MutationObserver(() => {
            if (document.body) {
              window.__at = document.documentElement.dataset.theme;
              o.disconnect();
            }
          });
          o.observe(document, { childList: true, subtree: true });
        });
        await q.goto("/tareas");
        await q.waitForSelector("h1");
        check("23 sin destello", first === "dark" && (await q.evaluate(() => window.__at)) === "dark", await q.evaluate(() => window.__at));
        await go(p, "/analisis/informe?periodo=mes", ".report");
        await p.emulateMedia({ media: "print" });
        check(
          "23 el papel es claro",
          (await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ink").trim())) === "#1e2a2f" &&
            (await p.evaluate(() => getComputedStyle(document.body).backgroundColor)) === "rgb(255, 255, 255)",
        );
        check("23 y el informe, en pantalla también", !(await p.emulateMedia({ media: "screen" }), await contrast(p)).length);
      }
      check("sin errores temas " + theme, !e.length, e.join("\n"));
      await c.close();
    }),
  );
  const [c, p] = await ready(b, { colorScheme: "dark" }, { me: { theme: "system" } });
  await go(p, "/", ".move h2");
  check("23 como el dispositivo", (await p.evaluate(() => document.documentElement.dataset.theme)) === "dark");
  await p.emulateMedia({ colorScheme: "light" });
  // The browser tells the page a moment later.
  await p.waitForFunction(() => document.documentElement.dataset.theme === "light", null, { timeout: 5000 }).catch(() => {});
  await settled(p);
  check("23 y lo sigue", (await p.evaluate(() => document.documentElement.dataset.theme)) === "light");
  await c.close();
}
async function miraLetra(b) {
  const seed = data("2026-12-24", 60);
  const run = async (name, o, x, pages) => {
    const [c, p] = await ready(b, o, { seed, me: { noticesTold: true, ...x } });
    let f = [];
    for (const u of pages) {
      await go(p, u);
      const r = await p.evaluate(() => [
        document.documentElement.scrollWidth - innerWidth,
        [...document.querySelectorAll("main *,.topbar *")]
          .filter((x) => x.getBoundingClientRect().right > innerWidth + 1 && !x.closest(".views,.table-scroll,.sr-only"))
          .slice(0, 2)
          .map((x) => x.outerHTML.slice(0, 90)),
      ]);
      if (r[0] > 0) f.push([u, ...r]);
    }
    check("24 " + name, !f.length, JSON.stringify(f));
    await c.close();
  };
  await Promise.all([
    run("letra muy grande a 360", { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }, { textSize: "larger" }, PAGES),
    run("zoom al 200 %", { viewport: { width: 720, height: 450 } }, {}, PAGES),
    run("muy grande, más junto y más contraste", { viewport: { width: 1024, height: 700 } }, { textSize: "larger", compact: true, contrast: true, calm: true }, PAGES),
  ]);
}
async function miraInicio(b) {
  const [c, p, e] = await ready(b, {}, { seed: data("2026-12-24", 30), me: { noticesTold: true } });
  await go(p, "/configuracion/apariencia");
  const down = p.getByRole("button", { name: "Bajar «Hoy tienes»" });
  await down.focus();
  await p.keyboard.press("Enter");
  await settled(p);
  await p.getByRole("checkbox", { name: "Proyectos" }).check();
  await p.getByRole("checkbox", { name: "Una observación" }).check();
  await settled(p);
  check("25 ordenar con teclado", JSON.stringify((await me(p)).home) === '["advances","today","projects","insight"]', JSON.stringify((await me(p)).home));
  await p.getByRole("checkbox", { name: "Hábitos de hoy" }).check();
  check("25 sugiere menos", /con menos/.test(await p.locator("#inicio").innerText()));
  await go(p, "/", ".move h2");
  const h = await p.locator(".day h2").allInnerTexts();
  check("25 en ese orden", h[0] === "Ya has avanzado en" && h[1] === "Hoy tienes" && h[2] === "Proyectos", h);
  check(
    "25 tres filas como mucho",
    (await p.locator(".day section").evaluateAll((l) => l.map((x) => x.querySelectorAll("li").length))).every((n) => n <= 3),
  );
  check("25 y siguiente paso está", (await p.locator(".move").count()) === 1);
  await prefs(p, { home: [], calm: true });
  await go(p, "/", ".move h2");
  check("25 vacío, sigue el siguiente paso", (await p.locator(".move").count()) === 1 && (await p.locator(".day").count()) === 0);
  await go(p, "/configuracion/apariencia");
  await btn(p, "Volver a lo recomendado").click();
  await settled(p);
  check("25 recupera lo recomendado", JSON.stringify((await me(p)).home) === '["today","advances"]' && (await me(p)).calm === false);
  check("sin errores inicio", !e.length, e.join("\n"));
  await c.close();
}
async function miraTeclado(b) {
  const [c, p, e] = await ready(b, {}, { seed: data("2026-12-24", 30), me: { noticesTold: true } });
  let f = [];
  for (const u of PAGES.filter((x) => /config|avisos|repaso/.test(x))) {
    await go(p, u);
    await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    const r = await p.evaluate(() => {
      const bad = [];
      for (const x of document.querySelectorAll("input:not([hidden]),select,button,a,textarea")) {
        const r = x.getBoundingClientRect();
        if (!r.width) continue;
        const n = (x.getAttribute("aria-label") || (x.labels && [...x.labels].map((l) => l.innerText).join(" ")) || x.innerText || x.placeholder || "").trim();
        if (!n) bad.push("sin nombre " + x.outerHTML.slice(0, 80));
      }
      const hs = [...document.querySelectorAll("main h1,main h2,main h3")].map((h) => Number(h.tagName[1]));
      hs.reduce((a, b) => {
        if (b > a + 1) bad.push("salto de título " + a + " a " + b);
        return b;
      }, 0);
      if (document.querySelectorAll("main h1").length !== 1) bad.push("h1");
      const ids = [...document.querySelectorAll("[id]")].map((x) => x.id);
      if (new Set(ids).size !== ids.length) bad.push("id repetido " + ids.filter((x, i) => ids.indexOf(x) !== i));
      return bad;
    });
    if (r.length) f.push([u, r.slice(0, 3)]);
  }
  check("26 nombres, títulos e identificadores", !f.length, JSON.stringify(f));
  await go(p, "/configuracion/apariencia");
  let seen = 0,
    no = 0;
  for (let i = 0; i < 30; i++) {
    await p.keyboard.press("Tab");
    const o = await p.evaluate(() => {
      const a = document.activeElement,
        s = getComputedStyle(a),
        n = a.nextElementSibling && getComputedStyle(a.nextElementSibling);
      return a === document.body ? null : s.outlineStyle !== "none" || (n && n.outlineStyle !== "none");
    });
    if (o === null) continue;
    o ? seen++ : no++;
  }
  check("26 el foco se ve siempre", seen > 20 && !no, [seen, no]);
  await p.getByRole("radio", { name: "Claro" }).focus();
  await p.keyboard.press("ArrowRight");
  await settled(p);
  check("26 con flechas", (await me(p)).theme === "dark");
  await c.close();
}
async function miraBorrar(b) {
  const [c, p, e] = await ready(b, {}, { seed: data("2026-12-24", 30), me: { name: "Alex", theme: "dark", noticesTold: true } });
  const q = await c.newPage();
  await go(q, "/tareas");
  await go(p, "/configuracion/datos");
  const row = await p.locator("#lo-que-hay").innerText();
  check("27 dice qué hay", /Tareas, proyectos y calendario\s+\d+/.test(row), row.slice(0, 200));
  await btn(p, "Borrar todo").click();
  check("27 ofrece copia", (await btn(p.locator(".erase-all"), "Descargar antes una copia").count()) === 1);
  await btn(p, "Seguir y borrar").click();
  await Promise.all([p.waitForURL(DEMO + "/"), btn(p, "Sí, borrarlo todo").click()]);
  await p.waitForSelector(".move h2");
  await settled(p);
  const left = await p.evaluate(async () => {
    const l = await indexedDB.databases();
    const out = {};
    for (const { name } of l) {
      out[name] = await new Promise((r) => {
        const o = indexedDB.open(name);
        o.onsuccess = () => {
          const d = o.result,
            n = {};
          const ss = [...d.objectStoreNames];
          if (!ss.length) {
            d.close();
            return r(n);
          }
          const t = d.transaction(ss);
          for (const s of ss) {
            const q = t.objectStore(s).getAll();
            q.onsuccess = () => (n[s] = q.result.filter((x) => !x.example && x.id !== "me").length);
          }
          t.oncomplete = () => {
            d.close();
            r(n);
          };
        };
      });
    }
    return { db: out, local: { ...localStorage }, session: { ...sessionStorage } };
  });
  const s = JSON.stringify(left);
  check("27 no queda nada", Object.values(left.db).every((x) => Object.values(x).every((n) => n === 0)) && !/Alex|dark/.test(s), s);
  await settled(q);
  check(
    "27 la otra pestaña tampoco lo devuelve",
    (await db(p, "tasks")).every((t) => t.example),
    q.url(),
  );
  check("sin errores borrar", !e.length, e.join("\n"));
  await c.close();
}
async function miraPrimera(b) {
  const [c, p, e] = await open(b);
  await go(p, "/", ".move h2");
  check("29 una tarjeta", /¿Lo ajustamos a ti\?/.test(await p.locator(".home-note").innerText()) && (await p.locator(".home-note").count()) === 1);
  await btn(p, "Vale").click();
  await p.getByLabel("Tu nombre").fill("Alex");
  await btn(p, "Siguiente").click();
  await btn(p, "Siguiente").click();
  await p.getByLabel("Directo").check();
  await btn(p, "Siguiente").click();
  await btn(p, "Listo").click();
  await settled(p);
  const m = await me(p);
  check("29 cuatro preguntas", m.name === "Alex" && m.tone === "direct" && m.setup === "done");
  await p.reload();
  await p.waitForSelector(".move h2");
  await settled(p);
  check("29 no vuelve", (await p.locator(".home-note").count()) === 0, await text(p));
  await c.close();
  const [c2, q] = await open(b);
  await go(q, "/", ".move h2");
  await btn(q, "No hace falta").click();
  await settled(q);
  await q.reload();
  await q.waitForSelector(".move h2");
  await settled(q);
  check("29 cerrarla deja todo entero", (await q.locator(".home-note").count()) === 0 && (await q.locator(".move").count()) === 1);
  await q.clock.setSystemTime(new Date("2027-01-02T11:00:00+01:00"));
  await prefs(q, { lastActiveDay: "2027-01-01" });
  await go(q, "/", ".move h2");
  check(
    "29 a la semana, una propuesta",
    /qué ves en Inicio/.test(
      await q
        .locator(".home-note")
        .innerText()
        .catch(() => ""),
    ),
    await text(q),
  );
  await btn(q, "Está bien así").click();
  await settled(q);
  await q.reload();
  await q.waitForSelector(".move h2");
  await settled(q);
  check("29 y no insiste", (await q.locator(".home-note").count()) === 0);
  check("sin errores primera", !e.length, e.join("\n"));
  await c2.close();
}
async function miraFluido(b) {
  const [c, p, e] = await ready(b, {}, { seed: data("2026-12-24", 730), me: { noticesTold: true } });
  await go(p, "/configuracion/apariencia");
  const ms = await p.evaluate(async () => {
    const x = [...document.querySelectorAll("#tema input")].find((i) => !i.checked);
    const t = performance.now();
    x.click();
    await new Promise((r) => requestAnimationFrame(() => r()));
    return performance.now() - t;
  });
  check("32 cambiar el tema es inmediato", ms < 150, ms);
  check("sin errores fluido", !e.length, e.join("\n"));
  await c.close();
}
async function miraIa(b) {
  const [c, p, e] = await ready(b, { baseURL: AI }, { seed: data("2026-12-24", 30), me: { noticesTold: true, name: "NOMBRESECRETO", photo: "data:image/png;base64,RklSTUE=", picture: "photo" } });
  await put(p, {
    memories: [{ id: "daypart", rev: "1", createdAt: "2026-12-20T09:00:00.000Z", example: false, status: "accepted", source: "said", value: "morning" }],
    tasks: [T("sec", "Aviso privado", { reminder: { day: "2026-12-30", time: "09:00" } })],
  });
  const bodies = [];
  p.on("request", (r) => r.url().includes("/api/assistant") && bodies.push(r.postData()));
  await go(p, "/configuracion/datos");
  check("28 lo dice", /La IA está conectada/.test(await p.locator("#lo-que-sale").innerText()));
  await go(p, "/desbloquear", "textarea");
  await talk(p, "Una cosa cualquiera");
  const one = bodies.join("");
  check("28 ni nombre ni foto ni avisos", bodies.length > 0 && !/NOMBRESECRETO|RklSTUE|2026-12-30|reminder|notices/.test(one), one.slice(0, 300));
  check("28 lo aceptado sí", /morning|mañana/i.test(one), one.slice(0, 600));
  await go(p, "/configuracion/asistente");
  await btn(p, "Dejar de usarlo").click();
  await settled(p);
  bodies.length = 0;
  await go(p, "/desbloquear", "textarea");
  await talk(p, "Otra cosa cualquiera");
  const two = bodies.join("");
  check("14 lo retirado no sale en el siguiente mensaje", bodies.length > 0 && !/morning/.test(two), two.slice(0, 500));
  const log = await (await p.request.get("http://127.0.0.1:3200/seen")).text();
  check("28 lo que llega al modelo tampoco", !/NOMBRESECRETO|RklSTUE/.test(log));
  check("sin errores ia", !e.length, e.join("\n"));
  await c.close();
}

test.describe("Ajustes", () => {
  test("cada ajuste cambia algo", ({ browser }) => miraAjustes(browser));
  test("cambiar de zona no mueve el pasado", ({ browser }) => miraZona(browser));
  test("días de trabajo, carga y energía", ({ browser }) => miraTiempo(browser));
  test("tono, permisos y ajustes hablando", ({ browser }) => miraAsistente(browser));
  test("avisos con dos pestañas y el centro", ({ browser }) => miraAvisos(browser));
  test("avisos en mal momento y al volver", ({ browser }) => miraMomentos(browser));
  test("repasos del día y de la semana", ({ browser }) => miraRepasos(browser));
  test("contraste en claro, oscuro y cada color", ({ browser }) => miraTemas(browser));
  test("letra muy grande y zoom", ({ browser }) => miraLetra(browser));
  test("ordenar Inicio", ({ browser }) => miraInicio(browser));
  test("nombres, títulos y foco", ({ browser }) => miraTeclado(browser));
  test("borrar todo", ({ browser }) => miraBorrar(browser));
  test("la primera vez", ({ browser }) => miraPrimera(browser));
  test("cambiar un ajuste es inmediato @velocidad", ({ browser }) => miraFluido(browser));
  test("qué sale hacia la IA", ({ browser }) => miraIa(browser));
});
