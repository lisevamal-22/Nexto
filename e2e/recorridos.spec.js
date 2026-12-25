import { expect, test } from "@playwright/test";
import { add, AI, blocks, box, btn, calm, check, day, db, go, habit, last, open, prefs, pts, put, row, settled, talk, task, text, TODAY, totals } from "./helpers";

/* Eight journeys from beginning to end. Each one looks at the same fact in every place that shows it. */

const base = { rev: "1", createdAt: "2026-12-01T09:00:00.000Z", example: false };
const count = async (page, store, test = () => true) => (await db(page, store)).filter(test).length;
/** The same figures in the four places that add up what was done. */
async function figures(page, name, wanted) {
  await go(page, "/analisis?periodo=este-mes"); const analysis = await totals(page);
  await go(page, "/analisis/informe?periodo=este-mes"); const report = await totals(page);
  check(`${name}: Análisis`, String(analysis) === String(wanted), `${analysis} y debían ser ${wanted}`);
  check(`${name}: informe`, String(report) === String(analysis), `${report} frente a ${analysis}`);
}
const undo = async (page) => { await btn(page.locator(".toast"), "Deshacer").click(); await settled(page); };
const everything = async (page) => { const all = {}; for (const store of ["tasks", "events", "rewards", "blocks", "habitLogs", "projects"]) all[store] = (await db(page, store)).map(({ rev, ...record }) => record).sort((a, b) => (a.id < b.id ? -1 : 1)); return JSON.stringify(all); };

test.describe("Recorridos completos", () => {
  test("1. de soltarlo todo a una tarea terminada, contada una sola vez en cada sitio", async ({ browser }) => {
    const [context, page, errors] = await open(browser);
    await calm(page); await prefs(page, { celebrations: true });
    await go(page, "/desbloquear", "textarea[id^=soltar]");
    await talk(page, "Tengo que llamar al dentista mañana y también pagar la luz y comprar bombillas");
    check("nada guardado sin mirar", (await count(page, "tasks")) === 0);
    await btn(last(page), "Guardar todo").click(); await settled(page);
    check("tres tareas", (await count(page, "tasks")) === 3, JSON.stringify((await db(page, "tasks")).map((item) => item.title)));
    const phone = await task(page, /dentista/i);
    await go(page, `/tareas/${phone.id}`);
    // The next step is one of them, and it is the same one everywhere.
    await go(page, "/");
    const proposed = await page.locator(".move h2").innerText(), start = page.locator(".move").getByRole("button", { name: /Empezar/ });
    await start.click(); await page.waitForURL("**/empezar/**"); await settled(page);
    const id = page.url().split("/").pop(), chosen = (await db(page, "tasks")).find((item) => item.id === id);
    check("propone una de las tres", !!chosen && !!proposed, proposed);
    const before = await everything(page), points = await pts(page);
    await btn(page, "Hecho").click(); await settled(page);
    await btn(page, "Dar la tarea por terminada").dblclick(); await settled(page);
    const events = await db(page, "events"), rewards = await db(page, "rewards");
    check("un registro del paso y uno de la tarea", events.filter((item) => item.type === "micro_done").length === 1 && events.filter((item) => item.type === "task_done").length === 1, JSON.stringify(events.map((item) => item.type)));
    check("un premio de cada", rewards.filter((item) => item.reason === "task").length === 1 && rewards.filter((item) => item.reason === "step").length === 1, JSON.stringify(rewards));
    check("los puntos suben", (await pts(page)) > points);
    check("una sola celebración", (await page.locator(".news").count()) <= 1);
    await figures(page, "terminada", [1, 1, 0, 0]);
    await go(page, "/tareas?vista=todas"); check("ya no está entre lo pendiente", !(await text(page)).includes(chosen.title) || /Hecha|Terminad/i.test(await text(page)));
    await go(page, "/"); check("Inicio propone otra cosa", (await page.locator(".move h2").innerText()) !== proposed);
    await go(page, "/ajolote"); const total = await pts(page); check("el cuarto dice los mismos puntos", (await text(page)).replace(/\D+/g, " ").split(" ").includes(String(total)), `${total}: ${(await text(page)).slice(0, 400)}`);
    await go(page, "/desbloquear", "textarea[id^=soltar]"); await talk(page, "¿Cuántos puntos tengo?");
    check("el asistente dice los mismos", (await last(page).innerText()).includes(String(total)), await last(page).innerText());
    // One thing at a time, from the log: everything as it was before finishing.
    await go(page, "/configuracion/datos");
    await page.getByText("Más opciones").click();
    for (let i = 0; i < 2; i++) { await page.locator(".log").getByRole("button", { name: /Deshacer/ }).first().click(); await settled(page); }
    const after = await everything(page);
    check("deshacer lo deja como estaba", after === before, `${after.length} / ${before.length}`);
    await go(page, "/analisis"); check("Análisis vuelve a estar en blanco", /Aquí irás viendo/.test(await text(page)));
    await go(page, "/analisis/informe"); check("el informe también", String(await totals(page)) === "0,0,0,0");
    check("sin errores", !errors.length, errors.join("\n"));
    await context.close();
  });

  test("2. un hábito cada tres días, hecho antes y después de lo previsto", async ({ browser }) => {
    const [context, page] = await open(browser);
    await calm(page); await go(page, "/habitos"); await habit(page, "Regar las plantas cada tres días");
    const [plants] = await db(page, "habits");
    const next = async (name, on, says) => { await page.clock.setFixedTime(new Date(`${day(on)}T11:00:00+01:00`)); await go(page, "/habitos?vista=todos"); const words = await row(page, "Regar las plantas").first().innerText(); check(name, words.includes(says), words); };
    void plants;
    await go(page, "/habitos"); await btn(page, "Hecho: Regar las plantas").click(); await settled(page);
    await next("desde el día que se hizo", 1, "domingo");
    const points = await pts(page);
    // Two days later, one before its time.
    await page.clock.setFixedTime(new Date(`${day(2)}T11:00:00+01:00`));
    await go(page, "/habitos?vista=todos"); await btn(page, "Hecho: Regar las plantas").first().click(); await settled(page);
    check("dos días apuntados, dos premios", (await count(page, "habitLogs")) === 2 && (await count(page, "rewards", (item) => item.reason === "habit")) === 2 && (await pts(page)) === points * 2, `${points} ${await pts(page)}`);
    await next("cuenta desde el día real", 3, "martes");
    // And five days after, late.
    await page.clock.setFixedTime(new Date(`${day(7)}T11:00:00+01:00`));
    await go(page, "/habitos"); check("tarde y sin reproches", !/atras|retras|fall|perdid/i.test(await text(page)) && (await row(page, "Regar las plantas").count()) > 0, await text(page));
    await btn(page, "Hecho: Regar las plantas").first().click(); await settled(page);
    check("el historial sigue", (await db(page, "habitLogs")).map((item) => item.day).sort().join() === [TODAY, day(2), day(7)].join());
    await figures(page, "hábito", [0, 0, 3, 0]);
    await context.close();
  });

  test("3. una rutina a medias: tres de cinco son tres", async ({ browser }) => {
    const [context, page] = await open(browser);
    await calm(page); await go(page, "/habitos");
    const plan = { from: TODAY, rule: { kind: "every", days: [], every: 1, times: 1, min: 1, max: 1 }, measure: null }, names = ["Beber agua", "Estirar", "Hacer la cama", "Desayunar", "Ventilar"];
    await habit(page, "Leer todos los días");
    const [model] = await db(page, "habits");
    await put(page, { habits: names.map((name, index) => ({ ...model, ...base, id: `h${index}`, name, startDay: TODAY, plans: [{ ...model.plans[0], from: TODAY }] })), routines: [{ ...base, id: "dia", name: "Mañana tranquila", notes: "", category: "Personal", shape: "circle", tone: "sage", part: null, days: [0, 1, 2, 3, 4, 5, 6], habitIds: names.map((_, index) => `h${index}`), status: "active", time: null }] });
    void plan;
    await go(page, "/habitos/rutina/dia");
    for (const name of names.slice(0, 3)) { await btn(page, `Hecho: ${name}`).first().click(); await settled(page); }
    const words = await text(page);
    check("tres de cinco", /3 de 5/.test(words), words); check("sin llamarlo fallo", !/fall|incomplet|no has/i.test(words), words);
    check("las otras dos siguen a mano", (await btn(page, "Hecho: Desayunar").count()) > 0 && (await btn(page, "Hecho: Ventilar").count()) > 0);
    check("tres premios, ninguno por la rutina entera", (await count(page, "rewards", (item) => item.reason === "habit")) === 3 && (await count(page, "rewards", (item) => item.reason === "routine")) === 0);
    await figures(page, "rutina", [0, 0, 3, 0]);
    await go(page, "/"); check("Inicio no lo cuenta como fallo", !/fall|incomplet/i.test(await text(page)));
    await context.close();
  });

  test("4. modo rescate: nada se mueve solo y el pasado queda", async ({ browser }) => {
    const [context, page] = await open(browser);
    await calm(page); await go(page, "/tareas");
    for (const title of ["Entregar el informe", "Renovar el DNI", "Ordenar el trastero", "Fregar"]) await add(page, title);
    await btn(page, /^Terminar.*Fregar|Fregar.*terminada|Hecha: Fregar/i, false).first().click().catch(async () => { const done = await task(page, /Fregar/); await go(page, `/tareas/${done.id}`); await btn(page, "Terminada").click(); });
    await settled(page);
    const all = await db(page, "tasks");
    await put(page, { tasks: all.filter((item) => item.status !== "done").map((item) => ({ ...item, deadline: day(-3), deadlineConfirmed: true })) });
    await go(page, "/");
    check("abrir no mueve nada", (await db(page, "tasks")).filter((item) => item.deadline === day(-3)).length === 3 && (await count(page, "blocks")) === 0);
    await page.getByRole("link", { name: "Entrar en modo rescate" }).click(); await btn(page, "Empezar el repaso").click();
    const seen = [];
    for (const choice of ["Sigue importando", "Más adelante", "Ya no hace falta"]) { seen.push(await page.locator("h1").innerText()); await btn(page, choice).click(); await settled(page); }
    check("nada cambia hasta aceptarlo", (await db(page, "tasks")).every((item) => item.status !== "archived" && !item.postponedUntil));
    await btn(page, "Aplicar estos cambios").click(); await settled(page);
    const by = Object.fromEntries((await db(page, "tasks")).map((item) => [item.title, item])), [kept, later, gone] = seen.map((title) => by[title]);
    check("se queda igual", kept.status !== "archived" && !kept.postponedUntil && kept.deadline === day(-3)); check("más adelante, con su fecha", !!later.postponedUntil && later.deadline === day(-3)); check("archivada, no borrada", gone.status === "archived");
    await figures(page, "rescate", [1, 0, 0, 0]);
    await go(page, `/tareas/${gone.id}`); await btn(page, /Recuperar/, false).first().click(); await settled(page); check("se puede recuperar", (await task(page, new RegExp(gone.title))).status !== "archived");
    await context.close();
  });

  for (const away of [3, 10, 60]) test(`5. volver después de ${away} días`, async ({ browser }) => {
    const [context, page] = await open(browser);
    await calm(page); await go(page, "/tareas"); await add(page, "Llamar al banco"); await add(page, "Pagar la luz antes del viernes");
    await go(page, "/habitos"); await habit(page, "Estirar todos los días"); await btn(page, "Hecho: Estirar").click(); await settled(page);
    await prefs(page, { lastActiveDay: TODAY });
    const before = { tasks: await db(page, "tasks"), logs: await db(page, "habitLogs"), points: await pts(page) };
    await page.clock.setFixedTime(new Date(`${day(away)}T11:00:00+01:00`));
    await go(page, "/");
    const words = await text(page);
    if (away >= 10) check("bienvenida", /Qué bien que estés/.test(words), words);
    check("sin cuentas ni reproches", !/\b\d+ días\b|atrasad|perdid|racha|vencid/i.test(words), words);
    check("nada perdido", JSON.stringify(await db(page, "tasks")) === JSON.stringify(before.tasks) && JSON.stringify(await db(page, "habitLogs")) === JSON.stringify(before.logs) && (await pts(page)) === before.points);
    check("un solo paso fácil", (await page.locator(".welcome-step, .move").count()) === 1);
    check("avisos sin avalancha", (await count(page, "notices", (item) => !item.doneAt && !item.readAt)) <= 5 && (await page.locator("aside.reminder").count()) <= 1);
    await go(page, "/ajolote"); check("el ajolote está bien", !/triste|enferm|hambre|abandon|echado de menos/i.test(await text(page)) && (await text(page)).includes(String(before.points)));
    await context.close();
  });

  test("6. cambiar preferencias cambia toda la app y no el pasado", async ({ browser }) => {
    const [context, page] = await open(browser);
    await calm(page); await go(page, "/tareas"); await add(page, "Fregar"); await add(page, "Llamar al banco");
    await go(page, `/tareas/${(await task(page, /Fregar/)).id}`); await btn(page, "Terminada").click(); await settled(page);
    const keep = async () => JSON.stringify([await db(page, "events"), await db(page, "rewards"), (await task(page, /Fregar/)).completedAt]), before = await keep();
    const preferences = (await db(page, "preferences"))[0];
    await prefs(page, { hour12: true, points: false, animations: "none", tone: "direct", zones: [...(preferences.zones ?? []), { zone: "Atlantic/Canary", since: new Date(`${TODAY}T10:30:00Z`).toISOString() }], reminders: false });
    for (const path of ["/", "/calendario", "/habitos", "/analisis", "/ajolote", "/avisos"]) { await go(page, path); check(`${path} sin puntos`, !/\d+ puntos|Nivel \d/i.test(await text(page)), await text(page)); }
    check("el pasado no se reescribe", (await keep()) === before);
    await figures(page, "otra zona", [1, 0, 0, 0]);
    check("sin animación", await page.evaluate(() => document.getAnimations().filter((item) => item.playState === "running").length === 0));
    await prefs(page, { points: true }); await go(page, "/ajolote"); check("los puntos seguían ahí", (await text(page)).includes(String(await pts(page))));
    await context.close();
  });

  test("7. borrar algo con de todo dentro no deja nada suelto, y lo logrado se queda", async ({ browser }) => {
    const [context, page, errors] = await open(browser);
    await calm(page); await go(page, "/tareas"); await add(page, "Preparar la maleta"); await add(page, "Salir de viaje");
    const bag = await task(page, /maleta/), trip = await task(page, /viaje/);
    await put(page, {
      projects: [{ ...base, id: "viaje", name: "Viaje", description: "", category: "Personal", shape: "circle", tone: "blue", startDate: null, targetDate: null, status: "active", statusBefore: null, notes: "", completedAt: null, firstSteps: [] }],
      tasks: [{ ...bag, projectId: "viaje", microactions: [{ id: "m1", title: "Sacarla", minutes: 5, doneAt: null }, { id: "m2", title: "Llenarla", minutes: 5, doneAt: null }], reminder: { day: day(1), time: "10:00" } }, { ...trip, projectId: "viaje", dependsOn: [{ taskId: bag.id, confirmed: true }] }],
      blocks: [{ ...base, id: "rato", taskId: bag.id, day: day(1), start: "12:00", minutes: 30 }],
    });
    await go(page, `/empezar/${bag.id}`); await btn(page, "Hecho").click(); await settled(page);
    const points = await pts(page); check("cuenta el paso", points > 0);
    await go(page, `/tareas/${bag.id}`); await btn(page, /Archivar|Ya no hace falta/, false).first().click(); await settled(page);
    await go(page, `/tareas/${bag.id}`); await btn(page, /para siempre/, false).first().click(); await btn(page.locator("dialog[open]"), "Eliminar para siempre").click(); await settled(page);
    check("ya no existe, ni su rato", !(await task(page, /maleta/)) && !(await blocks(page, bag.id)).length);
    check("nadie espera a lo borrado", !(await task(page, /viaje/)).dependsOn.length);
    check("ningún registro apunta a ella", !(await db(page, "events")).some((item) => item.taskId === bag.id) && !(await db(page, "rewards")).some((item) => item.sourceId === bag.id));
    check("los puntos se quedan", (await pts(page)) === points, `${await pts(page)} / ${points}`);
    await figures(page, "borrada", [0, 1, 0, 1]);
    for (const path of ["/", "/calendario", "/avisos", "/tareas/proyecto/viaje", `/tareas/${bag.id}`]) await go(page, path);
    await page.clock.setFixedTime(new Date(`${day(1)}T10:05:00+01:00`)); await go(page, "/"); check("no avisa de lo borrado", !/maleta/i.test(await page.locator("body").innerText()));
    check("sin errores", !errors.length, errors.join("\n"));
    await context.close();
  });

  test("8. la IA falla a mitad: el texto sigue y reintentar no duplica", async ({ browser }) => {
    const [context, page] = await open(browser, { baseURL: AI });
    await calm(page); await go(page, "/desbloquear", "textarea[id^=soltar]");
    await talk(page, "Tengo que pagar la luz"); await btn(last(page), "Guardar todo").click(); await settled(page);
    const before = await count(page, "tasks"), said = await count(page, "messages");
    await page.route("**/api/assistant", (route) => route.abort());
    await box(page).fill("Y mandar el justificante"); await btn(page, "Ordenar").click();
    await expect(btn(page, "Reintentar")).toBeVisible();
    check("el texto sigue", (await box(page).inputValue()) === "Y mandar el justificante"); check("nada a medias", (await count(page, "tasks")) === before && (await count(page, "messages")) === said);
    await go(page, "/tareas"); await add(page, "Fregar"); check("el resto funciona", !!(await task(page, /Fregar/)));
    await go(page, "/desbloquear", "textarea[id^=soltar]"); check("y sigue al volver", (await box(page).inputValue()) === "Y mandar el justificante");
    await btn(page, "Ordenar").click(); await expect(btn(page, "Reintentar")).toBeVisible();
    await page.unroute("**/api/assistant");
    await btn(page, "Reintentar").dblclick(); await last(page).waitFor(); await expect(box(page)).toHaveValue(""); await settled(page);
    check("un mensaje suyo y una respuesta", (await count(page, "messages")) === said + 2, String(await count(page, "messages")));
    await context.close();
  });

  test("dos toques, dos Intro o recargar a mitad no duplican", async ({ browser }) => {
    const [context, page] = await open(browser, { baseURL: AI });
    await calm(page); await go(page, "/tareas");
    const field = page.getByLabel("Tarea nueva"); await field.fill("Comprar pan"); await field.press("Enter"); await field.press("Enter"); await settled(page);
    check("dos Intro, una tarea", (await count(page, "tasks")) === 1);
    const bread = await task(page, /pan/); await go(page, `/tareas/${bread.id}`); await btn(page, "Terminada").dblclick(); await settled(page);
    check("dos toques, un premio", (await count(page, "rewards", (item) => item.reason === "task")) === 1 && (await count(page, "events", (item) => item.type === "task_done")) === 1);
    await go(page, "/habitos"); await habit(page, "Estirar todos los días");
    await btn(page, "Hecho: Estirar").click(); await page.reload(); await settled(page);
    check("recargar justo después lo conserva", (await count(page, "habitLogs")) === 1);
    // An answer that arrives when nobody is waiting for it any more.
    await go(page, "/desbloquear", "textarea[id^=soltar]"); await box(page).fill("LENTO pagar la luz"); await btn(page, "Ordenar").click();
    await go(page, "/tareas"); await page.waitForTimeout(6500); await settled(page);
    check("la respuesta tardía no guarda nada", (await count(page, "tasks")) === 1);
    await context.close();
  });
});
