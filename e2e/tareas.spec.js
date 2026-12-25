import { test } from "@playwright/test";
import fs from "node:fs";
import { DEMO, NOW, add, blocks, btn, calm, check, day, db, go, last, open, over, settled, small, talk, task, watch } from "./helpers";
const out = (name) => test.info().outputPath(name);

async function screens(b, mob) {
  const tag = mob ? "390" : "1440";
  const [c, p, e] = await open(b, mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  await go(p, "/", ".move h2");
  const pages = [
    ["hoy", "/tareas"],
    ["proximas", "/tareas?vista=proximas"],
    ["bandeja", "/tareas?vista=bandeja"],
    ["proyectos", "/tareas?vista=proyectos"],
    ["todas", "/tareas?vista=todas"],
    ["terminadas", "/tareas?vista=terminadas"],
    ["ficha", "/tareas/ejemplo-presentacion"],
    ["proyecto", "/tareas/proyecto/ejemplo-trimestre"],
    ["cal", "/calendario"],
    ["dia", "/calendario?vista=dia"],
    ["semana", "/calendario?vista=semana"],
    ["mes", "/calendario?vista=mes"],
    ["ajustes", "/configuracion"],
    ["inicio", "/"],
  ];
  for (const [n, u] of pages) {
    await go(p, u);
    if (n === "ficha") {
      await p.getByText("Detalles", { exact: true }).click();
      await p
        .getByRole("button", { name: /^Opciones de/ })
        .first()
        .click();
    }
    await settled(p);
    await over(p, n + " " + tag);
    await small(p, n + " " + tag);
  }
  await go(p, "/calendario");
  check("vista por defecto " + tag, (await p.locator(".views [aria-current]").innerText()) === (mob ? "Día" : "Semana"));
  if (mob) {
    await p.setViewportSize({ width: 360, height: 740 });
    for (const [n, u] of pages) {
      await go(p, u);
      await over(p, n + " 360");
    }
  }
  check("sin errores pantallas " + tag, !e.length, e.join("\n"));
  await c.close();
}
async function tasks(b) {
  const [c, p, e] = await open(b);
  await calm(p);
  // 1
  await go(p, "/tareas");
  check("Hoy vacío invita", /Así también está bien/.test(await p.locator("main").innerText()));
  await add(p, "Regar el ficus");
  await go(p, "/tareas?vista=todas");
  check("1 aparece en Todas", (await p.getByRole("link", { name: "Regar el ficus" }).count()) === 1);
  const f = await task(p, /ficus/);
  check("1 sin proyecto, sin prioridad, pendiente", f.projectId === null && f.priority === null && f.status === "todo");
  await p.getByLabel("Tarea nueva").fill("Llamar al banco mañana");
  check("lee la fecha antes de guardar", /Fecha límite: mañana/.test(await p.locator(".quick-read").innerText()));
  await btn(p, "Lo haré ese día").click();
  await p.keyboard.press("Tab");
  await btn(p, "Añadir").click();
  await settled(p);
  let t = await task(p, /banco/);
  check("fecha como plan", t.title === "Llamar al banco" && t.deadline === null && (await blocks(p, t.id))[0].day === day(1));
  await p.getByLabel("Tarea nueva").fill("Ver Mañana en la tele");
  await btn(p, "Quitar la fecha").click();
  await btn(p, "Añadir").click();
  await settled(p);
  check("fecha rechazada", !!(await task(p, /Mañana en la tele/)));
  // 3 y 5
  await p.getByRole("link", { name: "Regar el ficus" }).click();
  await p.waitForURL("**/tareas/*");
  for (const s of ["Uno largo", "Dos largo", "Tres largo", "Cuatro largo", "Cinco largo"]) {
    await p.getByLabel("Paso nuevo").fill(s);
    await btn(p, "Añadir").click();
    await settled(p);
  }
  for (const s of ["Uno largo", "Dos largo", "Tres largo"]) await btn(p, `Marcar «${s}» como hecho`).click();
  await settled(p);
  check("3 cuenta y porcentaje", (await p.locator(".section-head").first().innerText()).includes("3 de 5 pasos, 60 %"), await p.locator(".section-head").first().innerText());
  check("en marcha sola", (await task(p, /ficus/)).status === "doing");
  await p.locator(".steps").getByRole("button", { name: "Más pequeño" }).first().click();
  await settled(p);
  check("5 no baja", (await p.locator(".section-head").first().innerText()).includes("3 de 5 pasos, 60 %"));
  const piece = (await task(p, /ficus/)).microactions.find((s) => s.pieceOf);
  await btn(p, `Marcar «${piece.title}» como hecho`).click();
  await settled(p);
  check("5 el trozo suma", /70 %/.test(await p.locator(".section-head").first().innerText()));
  await btn(p, "Opciones de «Cinco largo»").click();
  await p.getByText("A medias", { exact: true }).click();
  await settled(p);
  check("a medias", /80 %/.test(await p.locator(".section-head").first().innerText()), await p.locator(".section-head").first().innerText());
  await btn(p, "Convertir en tarea aparte").click();
  await settled(p);
  check("paso a tarea", !!(await task(p, /^Cinco largo$/)));
  // reordenar con teclado
  const o0 = (await task(p, /ficus/)).microactions.map((s) => s.id).join();
  await p.getByLabel("Paso nuevo").fill("Seis");
  await p.keyboard.press("Enter");
  await settled(p);
  await btn(p, "Subir «Seis»").focus();
  await p.keyboard.press("Enter");
  await settled(p);
  const ids = (await task(p, /ficus/)).microactions;
  check("reordena con teclado", ids.at(-1).title !== "Seis");
  // todos hechos: pregunta
  for (let i = 0; i < 5; i++) {
    const m = p.getByRole("button", { name: /^Marcar «/ });
    if (!(await m.count())) break;
    await m.first().click();
    await settled(p);
  }
  check("pregunta antes de cerrar", /¿La damos por terminada\?/.test(await p.locator("main").innerText()) && (await task(p, /ficus/)).status === "doing");
  // edición con deshacer
  const ti = p.getByLabel("Título");
  await ti.fill("Regar todas las plantas");
  await ti.blur();
  await settled(p);
  await p.reload();
  await p.waitForSelector("h1 textarea");
  check("17 edición persiste", (await p.getByLabel("Título").inputValue()) === "Regar todas las plantas");
  // detalles
  await p.getByText("Detalles", { exact: true }).click();
  await p.getByLabel("Prioridad").selectOption("3");
  await p.getByLabel("Etiquetas").fill("Casa, verde");
  await p.getByLabel("Etiquetas").blur();
  await p.getByLabel("Fecha límite").fill(day(9));
  await settled(p);
  t = await task(p, /plantas/);
  check("detalles guardan solos", t.priority === 3 && t.prioritySource === "user" && t.tags.join() === "casa,verde" && t.deadline === day(9));
  // 6 plan
  const created = t.createdAt;
  await btn(p, "Elegir un rato").click();
  await p.getByLabel("Día", { exact: true }).fill(day(2));
  await p.getByLabel(/^Hora/).fill("11:00");
  await btn(p, "Ponerla en el calendario").click();
  await settled(p);
  let bl = await blocks(p, t.id);
  check("6 planeada", bl[0].day === day(2) && bl[0].start === "11:00");
  await btn(p, "Cambiar").first().click();
  await p.getByLabel("Día", { exact: true }).fill(day(3));
  await btn(p, "Guardar cambios").click();
  await settled(p);
  bl = await blocks(p, t.id);
  t = await task(p, /plantas/);
  check("6 mover no toca límite ni creación", bl.length === 1 && bl[0].day === day(3) && t.deadline === day(9) && t.createdAt === created);
  // 7
  await p.getByLabel("Más adelante").fill(day(2));
  await settled(p);
  t = await task(p, /plantas/);
  check("7 pospuesta y conservada", !!t.postponedUntil && t.status === "doing" && /Más adelante/.test(await p.locator(".sheet-status").innerText()));
  // 12
  const deps = async (a, bn) => {
    const x = await task(p, a);
    await go(p, "/tareas/" + x.id, "h1 textarea");
    await p.getByText("Detalles", { exact: true }).click();
    await p.getByLabel("Espera a").selectOption({ label: bn });
    await settled(p);
  };
  await go(p, "/tareas");
  for (const n of ["Alfa", "Beta", "Gamma"]) await add(p, n);
  await deps(/^Alfa$/, "Beta");
  check("12 bloqueada y enlazada", /Después de «Beta»/.test(await p.locator("main").innerText()));
  await deps(/^Beta$/, "Gamma");
  const g = await task(p, /^Gamma$/);
  await go(p, "/tareas/" + g.id, "h1 textarea");
  await p.getByText("Detalles", { exact: true }).click();
  const opts = await p.getByLabel("Espera a").locator("option").allInnerTexts();
  check("12 no ofrece círculos", !opts.includes("Alfa") && !opts.includes("Beta") && opts.length > 1);
  await btn(p, "Terminada").click();
  await settled(p);
  const be = await task(p, /^Beta$/);
  await go(p, "/tareas/" + be.id, "h1 textarea");
  check("12 se libera", !/Después de/.test(await p.locator("main").innerText()));
  // 8
  await btn(p, "Ya no hace falta").click();
  await settled(p);
  check("8 archivada", (await task(p, /^Beta$/)).status === "archived");
  await btn(p, "Recuperar").click();
  await settled(p);
  check("8 recuperada", (await task(p, /^Beta$/)).status === "todo");
  await btn(p, "Ya no hace falta").click();
  await settled(p);
  await go(p, "/tareas?vista=terminadas");
  await btn(p, "Eliminar «Beta» para siempre").click();
  check("8 aún existe", !!(await task(p, /^Beta$/)));
  await p.locator("dialog[open]").getByRole("button", { name: "Eliminar para siempre" }).click();
  await settled(p);
  check("8 eliminada", !(await task(p, /^Beta$/)));
  check("8 sin rastro", !JSON.stringify([await db(p, "changeLog"), await db(p, "blocks")]).includes('"Beta"') && !JSON.stringify(await db(p, "changeLog")).includes("«Beta»"));
  check("8 nadie la espera", (await task(p, /^Alfa$/)).dependsOn.length === 0);
  // bandeja
  await go(p, "/tareas?vista=bandeja");
  await add(p, "Lo del garaje", "Apuntar algo sin ordenar");
  await add(p, "Lo de la luz", "Apuntar algo sin ordenar");
  check("bandeja", (await task(p, /garaje/)).status === "inbox");
  await btn(p, "Organizar de una en una").click();
  await p.locator(".organize").getByRole("button", { name: "Cuando sea" }).click();
  await p.locator(".organize").getByRole("button", { name: "Hoy" }).click();
  await settled(p);
  check("organizar", (await db(p, "tasks")).filter((x) => x.status === "inbox").length === 0);
  // búsqueda y filtros
  await go(p, "/tareas?vista=todas");
  await p.getByLabel("Buscar").fill("garaje");
  await settled(p);
  check("busca", (await p.locator(".task-row").count()) === 1);
  await p.getByLabel("Buscar").fill("");
  await btn(p, "Filtrar").click();
  await p.getByLabel("Etiqueta").selectOption("verde");
  await settled(p);
  check("filtra", (await p.locator(".task-row").count()) === 1);
  await btn(p, "Quitar filtros").click();
  check("quita filtros", (await p.locator(".task-row").count()) > 2);
  check("sin errores tareas", !e.length, e.join("\n"));
  await c.close();
}
async function projects(b) {
  const [c, p, e] = await open(b);
  await calm(p);
  await go(p, "/tareas?vista=proyectos");
  check("vacío invita", /Todavía no hay proyectos/.test(await p.locator("main").innerText()));
  await p.getByLabel("Proyecto nuevo").fill("viaje a Lisboa");
  await p.keyboard.press("Enter");
  await p.waitForURL("**/proyecto/*");
  const url = new URL(p.url()).pathname;
  check("2 sin tareas no hay %", !/ %/.test(await p.locator("main").innerText()));
  for (const n of ["Reservar hotel", "Comprar billetes"]) await add(p, n, "Tarea nueva en Viaje a Lisboa");
  check("2 0 %", /0 de 2 tareas, 0 %/.test(await p.locator("main").innerText()));
  check("siguiente paso del proyecto", (await p.locator(".move").count()) === 1);
  await btn(p, "Terminar «Reservar hotel»").click();
  await settled(p);
  check("2 sube", /1 de 2 tareas, [1-9]\d %/.test(await p.locator("main").innerText()), await p.locator(".section-head").first().innerText());
  await btn(p, "Deshacer").click();
  await settled(p);
  check("4 un deshacer lo revierte", /0 de 2 tareas, 0 %/.test(await p.locator("main").innerText()) && (await db(p, "events")).filter((x) => x.type === "task_done").length === 0);
  // pausa
  await p.getByLabel("Estado del proyecto").selectOption("paused");
  await settled(p);
  const s0 = JSON.stringify(await db(p, "tasks"));
  await go(p, "/");
  check("10 en pausa no propone", !/hotel|billetes/i.test(await p.locator(".move").innerText()));
  await go(p, url);
  await p.getByLabel("Estado del proyecto").selectOption("active");
  await settled(p);
  check("10 vuelve igual", JSON.stringify(await db(p, "tasks")) === s0);
  await go(p, "/");
  check("10 vuelve a proponer", /hotel|billetes/i.test(await p.locator(".move").innerText()));
  // sacar, terminar con tareas
  await go(p, url);
  await btn(p, "Sacar «Comprar billetes» del proyecto").click();
  await settled(p);
  check("sacar no borra", (await task(p, /billetes/)).projectId === null);
  await p.getByLabel("Estado del proyecto").selectOption("done");
  await settled(p);
  check("pregunta por las pendientes", (await p.locator("dialog[open]").count()) === 1);
  await btn(p, "Sacarlas y seguir con ellas").click();
  await settled(p);
  check("cierra", (await db(p, "projects"))[0].status === "done" && (await task(p, /hotel/)).projectId === null && (await task(p, /hotel/)).status === "todo");
  await p.getByLabel("Estado del proyecto").selectOption("archived");
  await settled(p);
  await btn(p, "Eliminar «Viaje a Lisboa» para siempre").click();
  await p.locator("dialog[open]").getByRole("button", { name: "Eliminar para siempre" }).click();
  await settled(p);
  check("borrar proyecto conserva tareas", (await db(p, "projects")).length === 0 && (await db(p, "tasks")).length === 2);
  check("sin errores proyectos", !e.length, e.join("\n"));
  await c.close();
}
async function calendar(b) {
  const [c, p, e] = await open(b);
  await calm(p);
  await go(p, "/calendario?vista=dia&dia=" + day(1));
  check("horario supuesto visible", /09:00 a 21:00/.test(await p.locator("main").innerText()));
  await p.getByRole("button", { name: /Poner algo a las 09:00/ }).click();
  await p.getByLabel("Algo nuevo").fill("Escribir el prólogo");
  await p.keyboard.press("Enter");
  await settled(p);
  let t = await task(p, /prólogo/);
  let bl = await blocks(p, t.id);
  check("crear desde un hueco", bl[0].day === day(1) && bl[0].start === "09:00" && t.deadline === null);
  await p.locator(".entry").first().click();
  await btn(p, "Mover o cambiar").click();
  await p.getByLabel(/^Hora/).fill("10:00");
  await p.getByLabel("Duración").selectOption("60");
  await btn(p, "Guardar cambios").click();
  await settled(p);
  bl = await blocks(p, t.id);
  check("mover y duración", bl[0].start === "10:00" && bl[0].minutes === 60);
  await btn(p, "Añadir").click();
  await p.locator("dialog").getByLabel("Algo nuevo").fill("Clase de guitarra mañana a las 10:30");
  await p.locator("dialog .quick button[type=submit]").click();
  await settled(p);
  const g = await task(p, /guitarra/);
  check("cita detectada", g.appointment);
  check("solape lado a lado", (await p.locator(".side").first().locator(".entry").count()) === 2);
  await p.locator(".entry", { hasText: "prólogo" }).click();
  await btn(p, "Repartir en dos días").click();
  await settled(p);
  bl = await blocks(p, t.id);
  check("repartir", bl.length === 2 && bl.reduce((n, x) => n + x.minutes, 0) === 60);
  await p.locator(".entry", { hasText: "prólogo" }).click();
  await btn(p, "Quitar del calendario").click();
  await settled(p);
  check("quitar no borra", (await blocks(p, t.id)).length === 1 && !!(await task(p, /prólogo/)));
  // sobrecarga
  await p.locator(".entry", { hasText: "guitarra" }).click();
  await btn(p, "Mover o cambiar").click();
  await p.getByLabel("Duración").selectOption("90");
  await btn(p, "Guardar cambios").click();
  await settled(p);
  await go(p, "/tareas/" + t.id, "h1 textarea");
  await p.getByText("Detalles", { exact: true }).click();
  await p.getByLabel("Tiempo estimado").fill("100");
  await p.getByLabel("Tiempo estimado").blur();
  await go(p, "/configuracion/tiempo");
  await p.getByLabel("Desde las").fill("10:00");
  await p.getByLabel("Desde las").blur();
  await settled(p);
  await p.getByLabel("hasta las").fill("10:20");
  await p.getByLabel("hasta las").blur();
  await settled(p);
  await go(p, "/calendario?vista=dia&dia=" + day(1));
  check("dice que no cabe", /Hay más de lo que cabe/.test(await p.locator("main").innerText()));
  await go(p, "/configuracion/tiempo");
  await p.getByLabel("hasta las").fill("21:00");
  await p.getByLabel("hasta las").blur();
  await settled(p);
  // semana: arrastrar
  const from = (await blocks(p, t.id))[0];
  const wk = new Date(from.day + "T00:00:00Z");
  await go(p, "/calendario?vista=semana&dia=" + from.day);
  const cols = p.locator(".week > li");
  const idx = (wk.getUTCDay() + 6) % 7;
  const to = idx === 0 ? 1 : idx - 1;
  await cols.nth(idx).locator(".entry", { hasText: "prólogo" }).dragTo(cols.nth(to));
  await settled(p);
  const moved = (await blocks(p, t.id))[0];
  check("arrastrar cambia el día", moved.day !== from.day && moved.start === from.start, from.day + "->" + moved.day);
  check("carga en palabras", /Ligero|Equilibrado|Libre/.test(await p.locator(".week").innerText()));
  // repetición
  await go(p, "/tareas");
  await add(p, "Regar cactus");
  const r = await task(p, /cactus/);
  await go(p, "/tareas/" + r.id, "h1 textarea");
  await p.getByText("Detalles", { exact: true }).click();
  await btn(p, "Repetir").click();
  await p.getByLabel("Cómo se repite").selectOption("every");
  await btn(p, "Guardar").click();
  await settled(p);
  check("13 una sola guardada", (await blocks(p, r.id)).length === 1);
  await go(p, "/calendario?vista=semana&dia=" + day(7));
  check("13 previstas a la vista", (await p.locator(".entry-forecast").count()) >= 3);
  await p.clock.setSystemTime(new Date(Date.parse(NOW) + 15 * 864e5));
  await go(p, "/calendario?vista=dia");
  await settled(p);
  check("13 dos semanas: una sola", (await p.locator(".entry", { hasText: "cactus" }).count()) === 1 && (await db(p, "tasks")).filter((x) => /cactus/.test(x.title)).length === 1);
  await p.locator(".entry", { hasText: "cactus" }).click();
  await btn(p, "Mover o cambiar").click();
  check("pregunta el alcance", (await btn(p, "Solo esta vez").count()) === 1 && (await btn(p, "Esta y las siguientes").count()) === 1);
  await p.keyboard.press("Escape");
  await settled(p);
  check("Escape cierra", (await p.locator("dialog[open]").count()) === 0);
  await p.locator(".entry", { hasText: "cactus" }).click();
  await btn(p, "Terminada").click();
  await settled(p);
  const nx = (await db(p, "tasks")).find((x) => /cactus/.test(x.title) && x.status !== "done");
  check("13 cuenta desde el día real", (await blocks(p, nx.id))[0].day === day(17));
  await go(p, "/calendario?vista=mes");
  check("mes: día con avance", (await p.locator(".month-day .mark").count()) >= 1);
  await p.locator(".month-day").nth(10).click();
  await p.waitForURL("**vista=dia**");
  check("mes abre el día", true);
  check("sin errores calendario", !e.length, e.join("\n"));
  await c.close();
}
async function chat(b) {
  const [c, p, e] = await open(b);
  await calm(p);
  await go(p, "/tareas?vista=proyectos");
  for (const n of ["Viaje a Lisboa", "Web nueva"]) {
    await p.getByLabel("Proyecto nuevo").fill(n);
    await p.keyboard.press("Enter");
    await p.waitForURL("**/proyecto/*");
    await settled(p);
    await go(p, "/tareas?vista=proyectos");
  }
  await go(p, "/tareas");
  await add(p, "Terminar el informe");
  await add(p, "Dentista mañana a las 17:00");
  await add(p, "Probar el formulario de la web");
  await go(p, "/desbloquear", "textarea");
  const say = async (t) => {
    await talk(p, t);
    return await last(p).locator(".reply").innerText();
  };
  const inf = await task(p, /informe/);
  console.log("   ", await say("Ponme el informe el martes a las 10"));
  let bl = await blocks(p, inf.id);
  check("9 plan directo", bl.length === 1 && bl[0].start === "10:00" && (await task(p, /informe/)).deadline === null);
  console.log("   ", await say("¿Qué tengo mañana?"));
  check("responde el día", /Dentista a las 17:00/.test(await last(p).innerText()));
  console.log("   ", await say("Mete lo de reservar hotel en el viaje a Lisboa"));
  const h = await task(p, /hotel/);
  const lis = (await db(p, "projects")).find((x) => /Lisboa/.test(x.name));
  check("tarea nueva en su proyecto", h?.projectId === lis.id);
  console.log("   ", await say("Pausa la web"));
  check("15 pausa confirma", (await last(p).locator(".confirm").count()) === 1 && (await db(p, "projects")).every((x) => x.status === "active"));
  await last(p).locator(".confirm .primary").click();
  await settled(p);
  check("pausada", (await db(p, "projects")).find((x) => /Web/.test(x.name)).status === "paused");
  const d = await task(p, /Dentista/);
  const b0 = JSON.stringify(await blocks(p, d.id));
  console.log("   ", await say("Mueve el dentista al viernes a las 18:00"));
  check("15 mover cita confirma", (await last(p).locator(".confirm").count()) === 1 && JSON.stringify(await blocks(p, d.id)) === b0);
  await last(p).locator(".confirm .primary").click();
  await settled(p);
  bl = await blocks(p, d.id);
  check("cita movida", bl[0].start === "18:00" && JSON.stringify(bl) !== b0);
  console.log("   ", await say("Lo del garaje"));
  check("a la Bandeja", (await task(p, /garaje/))?.status === "inbox");
  console.log("   ", await say("Tengo que renovar el abono el jueves"));
  check("una pregunta si no está claro", (await btn(last(p), "No es el límite, lo haré ese día").count()) === 1);
  await btn(last(p), "No es el límite, lo haré ese día").click();
  await settled(p);
  const ab = await task(p, /abono/);
  console.log(
    "    ",
    ab.deadline,
    (await blocks(p, ab.id)).map((x) => x.day),
  );
  check("pasa a plan sin límite", ab.deadline === null && (await blocks(p, ab.id)).length === 1);
  // 9 misma tarea
  await go(p, "/tareas/" + h.id, "h1 textarea");
  await p.getByLabel("Título").fill("Reservar el hostal");
  await p.getByLabel("Título").blur();
  await settled(p);
  await go(p, "/tareas/proyecto/" + lis.id);
  check("9 editada en todas partes", /Reservar el hostal/.test(await p.locator("main").innerText()));
  // 17 copia
  await go(p, "/configuracion/datos");
  const [dl] = await Promise.all([p.waitForEvent("download"), btn(p, "Descargar una copia").click()]);
  const file = out("copia.json");
  await dl.saveAs(file);
  const dump = async () => JSON.stringify([await db(p, "tasks"), await db(p, "projects"), await db(p, "blocks"), await db(p, "messages"), await db(p, "events")]);
  const d0 = await dump();
  const c2 = await b.newContext({ baseURL: DEMO, viewport: { width: 1440, height: 900 }, locale: "es-ES" });
  const q = await c2.newPage();
  q.setDefaultTimeout(8000);
  watch(q, e);
  await go(q, "/configuracion/datos");
  await q.locator("input[type=file]").setInputFiles(file);
  await settled(q);
  await btn(q, "Cambiar mis datos").click();
  await settled(q);
  const d1 = JSON.stringify([await db(q, "tasks"), await db(q, "projects"), await db(q, "blocks"), await db(q, "messages"), await db(q, "events")]);
  const norm = (t) => JSON.stringify(JSON.parse(t), (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [z]) => (a < z ? -1 : 1))) : v));
  check("17 copia igual", norm(d0) === norm(d1));
  fs.writeFileSync(out("mala.json"), '{"app":"nexto","version":3,"data":{"tasks":{"x":{}}}}');
  await q.locator("input[type=file]").setInputFiles(out("mala.json"));
  await btn(q, "Cambiar mis datos").click();
  await settled(q);
  check("copia dañada no cambia nada", (await db(q, "tasks")).length === (await db(p, "tasks")).length && /No he cambiado nada/.test(await q.locator(".toast").innerText()));
  await c2.close();
  check("sin errores charla", !e.length, e.join("\n"));
  await c.close();
}
async function time(b) {
  const [c, p, e] = await open(b, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await calm(p);
  await go(p, "/tareas");
  await add(p, "Mandar el contrato para mañana");
  const t = await task(p, /contrato/);
  await add(p, "Pintar la silla mañana a las 11:00");
  const s = await task(p, /silla/);
  const b0 = JSON.stringify(await db(p, "blocks")),
    t0 = JSON.stringify(await db(p, "tasks"));
  await p.clock.setSystemTime(new Date(Date.parse(NOW) + 2 * 864e5));
  await go(p, "/tareas");
  await settled(p);
  check("11 nada se mueve", JSON.stringify(await db(p, "blocks")) === b0 && JSON.stringify(await db(p, "tasks")) === t0);
  const all = await p.locator("main").innerText();
  check("11 sin culpa", !/atrasad|vencid|retras|pendientes:/i.test(all) && /Repasar lo que tenía fecha/.test(all));
  await go(p, "/tareas?vista=todas");
  check("11 texto neutro", /Era para el/.test(await p.locator("main").innerText()));
  await go(p, "/tareas");
  await p.getByRole("link", { name: "Repasar lo que tenía fecha" }).click();
  await p.waitForURL("**/rescate**");
  await settled(p);
  await over(p, "repaso fechas");
  await p.getByLabel("Otra fecha").fill(day(8));
  await btn(p, "Cambiar fecha").click();
  await settled(p);
  await btn(p, "Aplicar estos cambios").click();
  await settled(p);
  check("11 fecha cambiada", (await task(p, /contrato/)).deadline === day(8));
  check("sin errores fechas", !e.length, e.join("\n"));
  await c.close();
}
async function volume(b) {
  const [c, p, e] = await open(b);
  await calm(p);
  const snap = await p.evaluate(() => 0);
  await go(p, "/configuracion/datos");
  const [dl] = await Promise.all([p.waitForEvent("download"), btn(p, "Descargar una copia").click()]);
  const file = out("vol.json");
  await dl.saveAs(file);
  const d = JSON.parse(fs.readFileSync(file));
  for (let i = 0; i < 500; i++) {
    const id = "v" + i;
    d.data.tasks[id] = {
      id,
      rev: "",
      createdAt: new Date(Date.parse(NOW) - i * 6e5).toISOString(),
      example: false,
      title: "Tarea número " + i,
      description: "",
      category: "Personal",
      projectId: null,
      tags: [],
      notes: "",
      priority: null,
      prioritySource: null,
      deadline: i % 4 ? null : day(i % 40),
      deadlineConfirmed: !(i % 4),
      appointment: false,
      estimateMin: 20,
      actualMin: null,
      energy: "medium",
      startDifficulty: 2,
      status: i % 9 ? "todo" : "doing",
      postponedUntil: null,
      microactions: [
        { id: id + "a", title: "Uno", minutes: 5, doneAt: null },
        { id: id + "b", title: "Dos", minutes: 5, doneAt: null },
      ],
      dependsOn: [],
      repeat: null,
      completedAt: null,
    };
    if (i % 3 === 0) d.data.blocks["b" + i] = { id: "b" + i, rev: "", createdAt: "x", example: false, taskId: id, day: day(i % 30), start: "10:00", minutes: 30 };
  }
  fs.writeFileSync(file, JSON.stringify(d));
  await p.locator("input[type=file]").setInputFiles(file);
  await btn(p, "Cambiar mis datos").click();
  await settled(p);
  check("500 dentro", (await db(p, "tasks")).length === 500);
  for (const u of ["/tareas", "/tareas?vista=proximas", "/tareas?vista=todas", "/calendario?vista=semana", "/calendario?vista=mes", "/"]) {
    const t0 = Date.now();
    await p.goto(u);
    await p.waitForSelector("h1");
    const ms = Date.now() - t0;
    check("18 abre " + u, ms < 1500, ms + " ms");
  }
  await go(p, "/tareas?vista=todas");
  const ms = await p.evaluate(async () => {
    const el = document.querySelector("input[type=search]");
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    let max = 0;
    for (const v of ["n", "nú", "número 4"]) {
      const t = performance.now();
      set.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
      max = Math.max(max, performance.now() - t);
    }
    return Math.round(max);
  });
  check("18 buscar es fluido", ms < 200, ms + " ms");
  const t1 = Date.now();
  await p.locator(".tick-button").first().click();
  await p.waitForSelector(".toast");
  check("18 terminar es fluido", Date.now() - t1 < 700, Date.now() - t1 + " ms");
  await c.close();
}

test.describe("Tareas", () => {
  test("las pantallas en el ordenador", ({ browser }) => screens(browser, false));
  test("las pantallas en el móvil", ({ browser }) => screens(browser, true));
  test("crear, dividir, terminar, repetir y archivar", ({ browser }) => tasks(browser));
  test("proyectos", ({ browser }) => projects(browser));
  test("calendario: planes, citas y fechas límite", ({ browser }) => calendar(browser));
  test("tareas y proyectos hablando", ({ browser }) => chat(browser));
  test("fechas límite y planes no se mezclan", ({ browser }) => time(browser));
  test("con 500 tareas va fluido @velocidad", ({ browser }) => volume(browser));
});
