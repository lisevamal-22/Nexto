import { test } from "@playwright/test";
import { AI, NOW, add, at, btn, calm, check, day, db, go, habit, last, logs, open, over, pts, row, settled, small, talk, text } from "./helpers";
const out = (name) => test.info().outputPath(name);

async function screens(b, mob) {
  const tag = mob ? "390" : "1440";
  const [c, p, e] = await open(b, mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  await go(p, "/", ".move h2");
  const pages = [
    ["inicio", "/"],
    ["habitos", "/habitos"],
    ["todos", "/habitos?vista=todos"],
    ["rutinas", "/habitos?vista=rutinas"],
    ["ritmo", "/habitos?vista=ritmo"],
    ["ficha", "/habitos/ejemplo-h-leer"],
    ["cantidad", "/habitos/ejemplo-h-agua"],
    ["rutina", "/habitos/rutina/ejemplo-r-noche"],
    ["paso", "/empezar/habito/ejemplo-h-leer"],
    ["paso-agua", "/empezar/habito/ejemplo-h-agua"],
    ["paso-rutina", "/empezar/rutina/ejemplo-r-noche"],
    ["ajolote", "/ajolote"],
    ["ajustes", "/configuracion"],
    ["cal-dia", "/calendario?vista=dia"],
    ["cal-semana", "/calendario?vista=semana"],
    ["cal-mes", "/calendario?vista=mes"],
  ];
  for (const [n, u] of pages) {
    await go(p, u);
    if (n === "ficha") await p.getByText("Detalles", { exact: true }).click();
    if (n === "rutina") {
      await p.getByText("Detalles", { exact: true }).click();
      await btn(p, "Ordenar o sacar").click();
    }
    if (n === "cal-dia") await p.getByText("Hábitos y rutinas", { exact: true }).click();
    await settled(p);
    await over(p, n + " " + tag);
    if (mob) await small(p, n);
  }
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
async function basics(b) {
  const [c, p, e] = await open(b);
  await p.clock.setSystemTime(at("2026-12-21T10:00:00+01:00"));
  await calm(p);
  await go(p, "/habitos");
  check("vacío invita", /Todavía no hay hábitos/.test(await text(p)));
  await habit(p, "correr los lunes, miércoles y viernes");
  await habit(p, "yoga cada 2 días");
  await habit(p, "leer 3 veces por semana");
  await habit(p, "Lavarme el pelo una vez cada diez días");
  check("crea cuatro", (await db(p, "habits")).length === 4);
  await p.getByLabel("Hábito nuevo").fill("meditar");
  await btn(p, "Crear").click();
  check("sin frecuencia, pregunta", /¿Cada cuánto te gustaría\?/.test(await text(p)) && (await db(p, "habits")).length === 4);
  await btn(p, "Una vez por semana").click();
  await btn(p, "Crear").click();
  await settled(p);
  check("con un toque", (await db(p, "habits")).length === 5);
  await btn(row(p, "Yoga"), "Hecho: Yoga").click();
  await settled(p);
  check("aviso con puntos", /\+10/.test(await p.locator(".toast").innerText()), await p.locator(".toast").innerText());
  check("sale de la lista", (await p.getByText(/^Ya apuntado hoy/).count()) === 1);
  await go(p, "/habitos?vista=todos");
  await p.clock.setSystemTime(at("2026-12-22T10:00:00+01:00"));
  await go(p, "/habitos");
  check("2 al día siguiente descansa", !/Yoga/.test(await text(p)));
  await p.clock.setSystemTime(at("2026-12-23T10:00:00+01:00"));
  await go(p, "/habitos");
  check("2 a los dos días, sí; correr también (1)", /Yoga/.test(await text(p)) && /Correr/.test(await text(p)));
  await p.clock.setSystemTime(at("2026-12-21T10:00:00+01:00"));
  await go(p, "/habitos?vista=todos");
  await btn(row(p, "Leer"), "Hecho: Leer").click();
  await settled(p);
  check("3 1 de 3", /1 de 3 esta semana/.test(await row(p, "Leer").innerText()));
  check("4 buen momento solo con historia", !/Buen momento/.test(await row(p, "Lavarme el pelo").innerText()));
  await btn(row(p, "Lavarme el pelo"), "Hecho: Lavarme el pelo").click();
  await settled(p);
  await p.reload();
  await p.waitForSelector(".habit-row");
  check("21 persiste", /1 de 3/.test(await row(p, "Leer").innerText()));
  // 10 cambio de regla
  await row(p, "Leer").getByRole("link").click();
  await p.waitForURL("**/habitos/*");
  await btn(p, "Cambiar").first().click();
  await p.locator(".rule-fields .number").fill("2");
  await btn(p, "Guardar").click();
  await settled(p);
  check("10 nueva frecuencia", /2 veces por semana/.test(await text(p)) && /1 de 2/.test(await text(p)));
  check("10 dos planes o el mismo día", (await db(p, "habits")).find((h) => h.name === "Leer").plans.length === 1);
  // 16 otro día
  await btn(p, "Lo hice otro día").click();
  check("16 no deja futuro", (await p.getByLabel("¿Qué día?").getAttribute("max")) === "2026-12-21");
  await p.getByLabel("¿Qué día?").fill("2026-12-20");
  await btn(p, "Apuntarlo").click();
  await settled(p);
  check(
    "16 ayer",
    (await logs(p, "Leer"))
      .map((l) => l.day)
      .sort()
      .join() === "2026-12-20,2026-12-21",
  );
  // 9 pausa
  const before = await pts(p);
  await btn(p, "Ponerlo en pausa").click();
  await btn(p, "Una semana").click();
  await settled(p);
  check("9 en pausa", /En pausa hasta/.test(await text(p)));
  check("9 puntos iguales", (await pts(p)) === before);
  await go(p, "/habitos?vista=todos");
  check("9 separado", (await p.getByRole("heading", { name: "En pausa" }).count()) === 1);
  await btn(p, "Retomar").click();
  await settled(p);
  check("9 vuelve", (await p.getByRole("heading", { name: "En pausa" }).count()) === 0);
  // archivar y eliminar
  await row(p, "Meditar").getByRole("link").click();
  await p.waitForURL("**/habitos/*");
  await btn(p, "Archivar").click();
  await settled(p);
  check("archivado", /Archivado/.test(await text(p)));
  await go(p, "/habitos?vista=todos");
  await p.getByText(/^Archivados/).click();
  await p
    .getByRole("button", { name: /Eliminar/ })
    .first()
    .click();
  check("explica lo que se pierde", /todo su historial/.test(await text(p)));
  // 11 ausencia
  const pt = await pts(p);
  await p.clock.setSystemTime(at("2027-01-14T18:00:00+01:00"));
  await go(p, "/");
  await settled(p);
  const w = await text(p);
  check("11 bienvenida sin reproche", /Qué bien que estés/.test(w) && !/días sin|semanas|perd/.test(w), w.replace(/\n/g, " ").slice(0, 200));
  check("11 un hábito pequeño", (await p.locator(".welcome-habit").count()) === 1);
  await btn(p, "Ir a Inicio").click();
  await go(p, "/habitos");
  check("11 una sola vez", (await p.locator(".habit-row", { hasText: "Yoga" }).count()) === 1 && !/atras|perdid|sin hacer/i.test(await text(p)));
  check("4 buen momento", /Buen momento/.test(await row(p, "Lavarme el pelo").innerText()));
  check("11 mismos puntos", (await pts(p)) === pt);
  await btn(p, "Hecho: Yoga").click();
  await settled(p);
  check("volver se reconoce", /\+15/.test(await p.locator(".toast").innerText()), await p.locator(".toast").innerText());
  await go(p, "/ajolote");
  check("reconocimientos", /puntos/.test(await text(p)) && /Volver también cuenta/.test(await text(p)));
  // 16 medianoche
  await p.clock.setSystemTime(at("2027-01-20T00:30:00+01:00"));
  await go(p, "/habitos?vista=todos");
  await btn(p, "Hecho: Yoga").click();
  await settled(p);
  await btn(row(p, "Yoga"), "Cuenta para ayer").click();
  await settled(p);
  check("16 cuenta para ayer", (await logs(p, "Yoga")).some((l) => l.day === "2027-01-19") && !(await logs(p, "Yoga")).some((l) => l.day === "2027-01-20"));
  check("sin errores básicos", !e.length, e.join("\n"));
  await c.close();
}
async function amounts(b) {
  const [c, p, e] = await open(b);
  await p.clock.setSystemTime(at("2026-12-24T10:00:00+01:00"));
  await calm(p);
  await go(p, "/habitos");
  await habit(p, "Leer 20 páginas cada día");
  const add = async (n) => {
    const o = row(p, "Leer");
    if (!(await o.locator(".habit-amount input").count()))
      await o
        .getByRole("button", { name: /^(Apuntar|Añadir)/ })
        .first()
        .click();
    await o.locator(".habit-amount input").fill(String(n));
    await btn(o, "Sumar").click();
    await settled(p);
  };
  await add(5);
  check("8 5 de 20", /5 de 20 páginas/.test(await row(p, "Leer").innerText()));
  check("8 5 puntos", (await pts(p)) === 5);
  await add(15);
  check("8 hecho", (await logs(p, "Leer"))[0].state === "done" && (await pts(p)) === 10);
  await btn(p.locator(".toast"), "Deshacer").click();
  await settled(p);
  check("17 deshacer cantidad", (await logs(p, "Leer"))[0].state === "partial" && (await pts(p)) === 5);
  await btn(row(p, "Leer"), "Con esto me vale por hoy").click();
  await settled(p);
  check("8 con esto me vale", (await logs(p, "Leer"))[0].state === "done" && (await pts(p)) === 10);
  // 7 versiones
  await habit(p, "dibujar 2 veces por semana");
  await row(p, "Dibujar").getByRole("link").click();
  await p.waitForURL("**/habitos/*");
  await p.getByText("Detalles", { exact: true }).click();
  await p.getByLabel("Cómo se hace").selectOption("versions");
  await btn(p, "Proponme unas").click();
  await settled(p);
  await btn(p, "Guardar versiones").click();
  await settled(p);
  await go(p, "/habitos");
  await btn(row(p, "Dibujar"), "Mínimo").click();
  await settled(p);
  const l = (await logs(p, "Dibujar"))[0];
  check("7 mínimo es hecho", l.state === "done" && l.entries[0].level === "min");
  // hoy no
  await habit(p, "estirar cada 3 días");
  await btn(p, "Hoy no: Estirar").click();
  await settled(p);
  check("hoy no, sin motivo", (await logs(p, "Estirar"))[0].state === "skipped" && /Vale, hoy no/.test(await p.locator(".toast").innerText()));
  // reservar, calendario 19
  await go(p, "/calendario?vista=semana");
  const load = await p.locator(".week [data-today] .load").innerText();
  check("19 no llena la semana", !(await p.locator(".week").innerText()).includes("Leer") && /Libre/i.test(load), load);
  await go(p, "/habitos");
  await p.getByText(/^Ya apuntado hoy/).click();
  await p.getByRole("link", { name: "Estirar" }).click();
  await p.waitForURL("**/habitos/*");
  await p.getByText("Detalles", { exact: true }).click();
  await btn(p, "Elegir día y hora").click();
  await p.getByLabel("Día", { exact: true }).fill("2026-12-25");
  await p.getByLabel(/^Hora, si/).fill("18:00");
  await p.getByLabel("Minutos").fill("240");
  await btn(p, "Reservar").click();
  await settled(p);
  await go(p, "/calendario?vista=semana");
  check("19 el rato sí cuenta", /Hábito 18:00/.test(await p.locator(".week").innerText()) && /Ligero/i.test(await p.locator(".week > li").nth(4).innerText()));
  await p.locator(".entry", { hasText: "Estirar" }).click();
  check("19 diálogo", (await btn(p, "Mover o cambiar").count()) === 1);
  await btn(p, "Quitar del calendario").click();
  await settled(p);
  check("19 quitar no borra", (await db(p, "blocks")).length === 0 && (await db(p, "habits")).length === 3);
  await btn(p.locator(".toast"), "Deshacer").click();
  await go(p, "/configuracion/habitos");
  await p.locator("#habitos-calendario input").click();
  await settled(p);
  await go(p, "/calendario?vista=semana");
  check("19 se esconden", !(await p.locator(".week").innerText()).includes("Estirar"));
  await go(p, "/calendario?vista=dia");
  check("19 tampoco en el día", (await p.getByText("Hábitos y rutinas").count()) === 0);
  await go(p, "/");
  check("Inicio cuenta los hábitos", /Dibujar/.test(await p.locator(".day").innerText()));
  // copia 21
  await go(p, "/configuracion/datos");
  const [d] = await Promise.all([p.waitForEvent("download"), btn(p, "Descargar una copia").click()]);
  const f = out("copia.json");
  await d.saveAs(f);
  const plano = async () => JSON.stringify((await db(p, "habitLogs")).map(({ rev, ...l }) => Object.entries(l).sort()));
  const h0 = await plano();
  await go(p, "/habitos");
  await habit(p, "sobra cada día");
  await go(p, "/configuracion/datos");
  await p.locator("input[type=file]").setInputFiles(f);
  await btn(p, "Cambiar mis datos").click();
  await settled(p);
  check("21 copia devuelve lo mismo", (await plano()) === h0 && (await db(p, "habits")).length === 3);
  check("sin errores cantidades", !e.length, e.join("\n"));
  await c.close();
}
async function routines(b) {
  const [c, p, e] = await open(b);
  await p.clock.setSystemTime(at("2026-12-24T21:30:00+01:00"));
  await calm(p);
  await go(p, "/habitos?vista=rutinas");
  await p.getByLabel("Rutina nueva").fill("Antes de dormir");
  await p.getByLabel("Momento del día").selectOption("evening");
  await btn(p, "Crear").click();
  await p.waitForURL("**/rutina/*");
  const url = new URL(p.url()).pathname;
  for (const s of ["Uno", "Dos", "Tres", "Cuatro", "Cinco"]) {
    await p.getByLabel("Paso nuevo de la rutina").fill(s);
    await p.keyboard.press("Enter");
    await settled(p);
  }
  check("cinco pasos", (await p.locator(".habit-row").count()) === 5);
  await btn(p, "Ordenar o sacar").click();
  await btn(p, "Subir «Cinco»").focus();
  await p.keyboard.press("Enter");
  await settled(p);
  check("ordenar con teclado", (await db(p, "routines"))[0].habitIds.length === 5 && (await p.locator(".habit-row a").allInnerTexts()).join() === "Uno,Dos,Tres,Cinco,Cuatro");
  await btn(p, "Listo").click();
  for (const s of ["Uno", "Dos", "Tres"]) {
    await btn(p, "Hecho: " + s).click();
    await settled(p);
  }
  check("5 tres de cinco", /3 de 5, 60 %/.test(await text(p)));
  await go(p, "/habitos");
  check("la rutina del momento primero", /Antes de dormir/.test(await p.locator(".routine-now").innerText()));
  await btn(p, "Terminar por hoy").click();
  await settled(p);
  check("5 cierra sin reproche", /Terminada por hoy/.test(await text(p)) && !/falt|quedan/i.test(await text(p)));
  check("5 tres registros", (await db(p, "habitLogs")).length === 3 && (await pts(p)) === 30);
  await p.clock.setSystemTime(at("2026-12-25T21:30:00+01:00"));
  await go(p, url);
  check("5 día nuevo", !/3 de 5/.test(await text(p)) && (await db(p, "habitLogs")).length === 3);
  // 6 completa, paso a paso
  await p.getByRole("link", { name: "Paso a paso" }).click();
  await p.waitForURL("**/empezar/rutina/*");
  await btn(p, "Saltar").click();
  check("saltar pasa al siguiente", (await p.locator("h1").innerText()) === "Dos");
  for (let i = 0; i < 4; i++) {
    await btn(p, "Hecho").click();
    await settled(p);
  }
  check("vuelve a lo saltado", (await btn(p, "Volver a lo que salté").count()) === 1);
  await btn(p, "Volver a lo que salté").click();
  await btn(p, "Hecho").click();
  await settled(p);
  check("6 completa", /Rutina completa/.test(await text(p)));
  check("6 puntos una vez", (await pts(p)) === 30 + 65, await pts(p));
  await btn(p.locator(".toast"), "Deshacer").click();
  await settled(p);
  check("17 un deshacer lo revierte todo", (await pts(p)) === 30 + 40 && (await db(p, "habitLogs")).filter((l) => l.day === "2026-12-25").length === 4, await pts(p));
  // 15 compartido
  await go(p, "/habitos?vista=rutinas");
  await p.getByLabel("Rutina nueva").fill("Tarde tranquila");
  await p.getByLabel("Momento del día").selectOption("");
  await btn(p, "Crear").click();
  await p.waitForURL("**/rutina/*");
  await p.getByLabel("Paso nuevo de la rutina").fill("uno");
  await p.keyboard.press("Enter");
  await settled(p);
  check("15 avisa", /También está en/.test(await p.locator(".toast").innerText()));
  check("15 sin duplicar", (await db(p, "habits")).length === 5);
  // días de la rutina
  await go(p, url);
  await p.getByText("Detalles", { exact: true }).click();
  await p.getByLabel("Domingo").click({ force: true });
  check("pregunta por los hábitos", /¿Cambio también los días/.test(await text(p)));
  await btn(p, "Sí, la rutina y sus hábitos").click();
  await settled(p);
  check(
    "cambian con ella",
    (await db(p, "habits")).every((h) => h.plans.at(-1).rule.days.length === 6),
  );
  // borrar rutina conserva
  await btn(p, "Archivar").click();
  await settled(p);
  await p
    .getByRole("button", { name: /Eliminar/ })
    .first()
    .click();
  check("explica", /Sus hábitos y lo que has hecho/.test(await text(p)));
  check("sin errores rutinas", !e.length, e.join("\n"));
  await c.close();
}
async function chat(b) {
  const [c, p, e] = await open(b);
  await calm(p);
  const say = async (t) => {
    await go(p, "/desbloquear", "textarea");
    await talk(p, t);
    await settled(p);
    return (await last(p).innerText()).replace(/\n/g, " ");
  };
  let r = await say("Quiero estudiar inglés tres veces por semana");
  check(
    "crea",
    (await db(p, "habits")).some((h) => h.name === "Estudiar inglés"),
    r,
  );
  await go(p, "/habitos");
  await habit(p, "Leer 20 páginas 3 veces por semana");
  r = await say("Hoy he leído 10 páginas");
  check("12 mismo hábito", /10 de 20 páginas/.test(r) && (await db(p, "habits")).length === 2, r);
  await go(p, "/habitos");
  check("12 visto en Hábitos", /10 de 20/.test(await row(p, "Leer").innerText()));
  r = await say("Creo que debería hacer más ejercicio");
  check("13 no crea", (await db(p, "habits")).length === 2 && (await db(p, "tasks")).length === 0, r);
  r = await say("Mejor leer una vez por semana");
  check("14 pregunta", (await last(p).locator(".confirm").count()) === 1 && (await db(p, "habits")).find((h) => h.name === "Leer").plans.at(-1).rule.times === 3, r);
  await btn(last(p), "Cambiarlo").click();
  await settled(p);
  check("14 y cambia al aceptar", (await db(p, "habits")).find((h) => h.name === "Leer").plans.at(-1).rule.times === 1);
  r = await say("Créame una rutina para antes de dormir");
  await btn(last(p), "Sí, con esos").click();
  await settled(p);
  check("rutina creada", (await db(p, "routines"))[0]?.habitIds.length === 3, r);
  r = await say("Pausa leer hasta enero");
  await btn(last(p), "Pausar").click();
  await settled(p);
  check("pausa", !!(await db(p, "habits")).find((h) => h.name === "Leer").pauses.length, r);
  r = await say("¿Qué hábito me va bien ahora?");
  check("propone uno que no está en pausa", (await last(p).locator(".move").count()) === 1 && !/Te iría bien «Leer»/.test(r), r);
  await go(p, "/");
  check("siguiente paso con hábitos", (await p.locator(".move-habit").count()) === 1);
  await btn(p, "Tengo poca energía").count();
  await btn(p, "Empezar").click();
  await p.waitForURL("**/empezar/**");
  check("abre el paso", /habito|rutina/.test(p.url()));
  // rescate
  await go(p, "/rescate");
  await btn(p, "Seguir").click();
  check("rescate ofrece descanso", /descansar algún hábito/.test(await text(p)));
  await p.getByLabel("Estudiar inglés").click();
  await btn(p, "Seguir").click();
  check("nada aún", !(await db(p, "habits")).find((h) => h.name === "Estudiar inglés").pauses.length);
  await btn(p, "Aplicar estos cambios").click();
  await settled(p);
  check("todo al final", !!(await db(p, "habits")).find((h) => h.name === "Estudiar inglés").pauses.length);
  check("rescate sin hábitos", (await p.locator(".move-habit").count()) === 0);
  // tarea a hábito
  await go(p, "/tareas");
  await add(p, "Regar las plantas");
  await go(p, "/tareas?vista=todas");
  await p.getByRole("link", { name: "Regar las plantas" }).click();
  await p.waitForURL("**/tareas/*");
  await p.getByText("Detalles", { exact: true }).click();
  await btn(p, "Repetir").click();
  await btn(p, "Guardar").click();
  await settled(p);
  await btn(p, "Convertirla en hábito").click();
  await p.waitForURL("**/habitos/*");
  await settled(p);
  check("convertida", /Regar las plantas/.test(await p.locator("h1 textarea").inputValue()) && (await db(p, "tasks"))[0].status === "archived");
  check("sin errores charla", !e.length, e.join("\n"));
  await c.close();
}
async function notices(b, mob) {
  const [c, p, e] = await open(b, mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  await p.clock.setSystemTime(at("2026-12-24T09:58:00+01:00"));
  await calm(p);
  await go(p, "/habitos");
  await habit(p, "leer cada día");
  await habit(p, "yoga cada día");
  for (const n of ["Leer", "Yoga"]) {
    await go(p, "/habitos");
    await row(p, n).getByRole("link").click();
    await p.waitForURL("**/habitos/*");
    await p.getByText("Detalles", { exact: true }).click();
    await btn(p, "Poner un aviso").click();
    check("20 dice el límite", /mientras tengas Nexto abierto/.test(await text(p)));
    await p.locator(".repeat input[type=time]").fill(n === "Leer" ? "10:05" : "10:20");
    await btn(p, "Guardar el aviso").click();
    await settled(p);
  }
  await go(p, "/");
  check("20 todavía nada", (await p.locator(".reminder").count()) === 0);
  const later = async (n) => {
    await p.clock.runFor(n);
    await settled(p);
  };
  await p.clock.setSystemTime(at("2026-12-24T10:04:50+01:00"));
  await later(20000);
  await later(20000);
  check(
    "20 aparece",
    /¿Te apetece leer\?/.test(
      await p
        .locator(".reminder")
        .innerText()
        .catch(() => ""),
    ),
  );
  if (mob) {
    await over(p, "aviso");
    await small(p, "aviso");
  }
  await btn(p, "Recordar más tarde").click();
  await btn(p, "En 10 minutos").click();
  await later(60000);
  check("20 aplazado", (await p.locator(".reminder").count()) === 0);
  await later(570000);
  check("20 vuelve una vez", (await p.locator(".reminder").count()) === 1);
  await btn(p, "Cerrar el aviso").click();
  await p.reload();
  await p.waitForSelector("h1");
  await later(30000);
  check("20 no se repite", (await p.locator(".reminder").count()) === 0);
  await go(p, "/habitos");
  await btn(p, "Hecho: Yoga").click();
  await p.clock.setSystemTime(at("2026-12-24T10:19:50+01:00"));
  await later(20000);
  await later(20000);
  check("20 no si está hecho", (await p.locator(".reminder").count()) === 0);
  await go(p, "/configuracion/avisos");
  const n = p.getByLabel(/Avisar también fuera/);
  await n.click();
  await settled(p);
  const st = await p.evaluate(() => Notification.permission);
  check("20 sin permiso sigue bien", st === "granted" || /El navegador no lo permite/.test(await text(p)), st);
  check("sin errores avisos", !e.length, e.join("\n"));
  await c.close();
}
async function volume(b) {
  const [c, p, e] = await open(b);
  await calm(p);
  await go(p, "/habitos");
  await habit(p, "base cada día");
  await p.evaluate(
    () =>
      new Promise((res, rej) => {
        indexedDB.databases().then((l) => {
          const o = indexedDB.open(l[0].name);
          o.onsuccess = () => {
            const d = o.result,
              t = d.transaction(["habits", "habitLogs"], "readwrite"),
              h = t.objectStore("habits"),
              L = t.objectStore("habitLogs");
            h.getAll().onsuccess = (ev) => {
              const x = ev.target.result[0];
              for (let i = 0; i < 40; i++) {
                const id = "v" + i;
                h.put({ ...x, id, name: "Hábito " + i, startDay: "2024-12-20", plans: [{ ...x.plans[0], from: "2024-12-20" }] });
                for (let k = 1; k < 730; k++) {
                  const day = new Date(Date.now() - k * 864e5).toISOString().slice(0, 10);
                  L.put({
                    id: id + "@" + day,
                    rev: "",
                    createdAt: day + "T10:00:00Z",
                    example: false,
                    habitId: id,
                    day,
                    state: "done",
                    entries: [{ at: day + "T10:00:00Z", amount: null, level: null, energy: "medium" }],
                    target: null,
                  });
                }
              }
            };
            t.oncomplete = () => {
              d.close();
              res();
            };
            t.onerror = rej;
          };
        });
      }),
  );
  for (const u of ["/habitos", "/habitos?vista=todos", "/habitos?vista=ritmo", "/habitos/v3", "/", "/calendario?vista=mes"]) {
    const t = Date.now();
    await p.goto(u);
    await p.waitForSelector("h1");
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r))));
    const ms = Date.now() - t;
    check("22 abre " + u, ms < 3000, ms + " ms");
  }
  await go(p, "/habitos");
  const b1 = p.getByRole("button", { name: /^Hecho: / }).first();
  const ms = await b1.evaluate(
    (el) =>
      new Promise((r) => {
        const t = performance.now();
        el.click();
        requestAnimationFrame(() => setTimeout(() => r(performance.now() - t)));
      }),
  );
  check("22 marcar", ms < 200, Math.round(ms) + " ms");
  check("sin errores volumen", !e.length, e.join("\n"));
  await c.close();
}
async function aiHabits(b) {
  const [c, p, e] = await open(b, { baseURL: AI });
  await calm(p);
  const say = async (t) => {
    await go(p, "/desbloquear", "textarea");
    await talk(p, t);
    await settled(p);
  };
  const leer = async () => (await db(p, "habits")).find((h) => h.name === "Leer");
  await say("HABITO CREA");
  let h = await leer();
  check("IA crea", h && h.plans[0].rule.times === 3 && h.plans[0].measure.target === 20, JSON.stringify(h?.plans));
  await say("HABITO LEIDO");
  check("IA registra", (await logs(p, "Leer"))[0]?.entries[0].amount === 10);
  await say("HABITO CAMBIA");
  check("IA no cambia sin permiso", (await leer()).plans.at(-1).rule.times === 3 && (await last(p).locator(".confirm").count()) === 1);
  const n = JSON.stringify(await db(p, "habits")) + JSON.stringify(await db(p, "habitLogs"));
  await say("HABITO BASURA");
  check("IA basura no toca nada", JSON.stringify(await db(p, "habits")) + JSON.stringify(await db(p, "habitLogs")) === n, (await last(p).innerText()).replace(/\n/g, " "));
  check("sin errores IA", !e.length, e.join("\n"));
  await c.close();
}

/** How many times, the days that suit it and the rest between them, all in one habit, and also by weeks and months. */
async function layers(b) {
  const [c, p, e] = await open(b);
  await calm(p); await go(p, "/habitos");
  await p.getByLabel("Hábito nuevo").fill("Mascarilla del pelo 3 veces por semana");
  await btn(p, "Cambiar la frecuencia").click();
  const days = p.getByRole("group", { name: "Días que te vienen mejor" });
  for (const name of ["Martes", "Jueves", "Domingo"]) await days.getByRole("checkbox", { name }).check({ force: true });
  await p.getByLabel("Entre una vez y la siguiente").selectOption({ label: "Un día sí y otro no" });
  const said = "3 veces por semana, mejor martes, jueves y domingo, un día sí y otro no";
  check("se lee entero antes de crear", (await p.locator(".habit-read [role=status]").innerText()).includes(said));
  await btn(p, "Crear").click(); await settled(p);
  const { rule } = (await db(p, "habits")).find((one) => /Mascarilla/.test(one.name)).plans.at(-1);
  check("se guardan las tres cosas", rule.times === 3 && rule.gap === 2 && [...rule.on].sort().join() === "0,2,4", JSON.stringify(rule));
  await go(p, `/habitos/${(await db(p, "habits")).find((one) => /Mascarilla/.test(one.name)).id}`);
  check("y se ven en su página", (await text(p)).includes(said));
  await btn(p, "Cambiar").first().click();
  await p.getByLabel("Con qué frecuencia").selectOption("months");
  await p.getByLabel(/Una vez cada/).fill("2"); await p.getByLabel("Qué día del mes").selectOption("5");
  await btn(p, "Guardar").first().click(); await settled(p);
  check("cada dos meses", (await text(p)).includes("Cada 2 meses, hacia el día 5"));
  check("sin errores", !e.length, e.join("\n"));
  await c.close();
}

test.describe("Habitos", () => {
  test("cada cuánto, por capas", ({ browser }) => layers(browser));
  test("las pantallas en el ordenador", ({ browser }) => screens(browser, false));
  test("las pantallas en el móvil", ({ browser }) => screens(browser, true));
  test("frecuencias y la siguiente vez", ({ browser }) => basics(browser));
  test("cantidades, versiones y a medias", ({ browser }) => amounts(browser));
  test("rutinas hechas en parte", ({ browser }) => routines(browser));
  test("hábitos hablando", ({ browser }) => chat(browser));
  test("avisos en el ordenador", ({ browser }) => notices(browser, false));
  test("avisos en el móvil", ({ browser }) => notices(browser, true));
  test("con años de registros va fluido @velocidad", ({ browser }) => volume(browser));
  test("hábitos con IA", ({ browser }) => aiHabits(browser));
});
