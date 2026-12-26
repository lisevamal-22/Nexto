import { test } from "@playwright/test";
import { add, box, btn, check, clean, db, go, habit, last, me, open, pts, settled, talk, task, text, totals } from "./helpers";

/* Thirteen days of an invented person, all through the interface. Each evening, what every place says is compared with the records. */

const SHOTS = process.env.SEMANA_SHOTS;
const BLAME = /atrasad|retras|vencid|has fallado|has perdido|perdid[oa]s?\b|deberías|culpa|incumpl|no has (hecho|cumplido|terminado)/i;
const dayN = (n) => `2027-01-${String(11 + n).padStart(2, "0")}`; // The 11th is a Monday
const HABITS = "Hecho: ";

test("trece días seguidos: cada noche todo cuadra", async ({ browser }) => {
  test.setTimeout(240_000);
  const [context, page, errors] = await open(browser, { viewport: { width: 1280, height: 860 } }, `${dayN(0)}T09:00:00+01:00`);
  const past = new Map(); let today = 0, points = 0;
  const when = async (n, time) => { today = n; await page.clock.setSystemTime(new Date(`${dayN(n)}T${time}:00+01:00`)); await go(page, "/"); await page.waitForTimeout(700); await settled(page); }; // Notices are looked at a moment after opening
  const shot = async (name) => { await straight(); if (SHOTS) { await settled(page); await page.screenshot({ path: `${SHOTS}/${String(today).padStart(2, "0")}-${name}.png`, fullPage: true }); } };
  /** Nothing is left shifted to one side. */
  const straight = async () => { const moved = await page.evaluate(() => [...document.querySelectorAll("html, body, main, .focus")].filter((item) => item.scrollLeft).map((item) => `${item.className} ${item.scrollLeft}`)); check(`día ${today}: nada corrido en ${new URL(page.url()).pathname}`, !moved.length, moved.join()); };
  const rows = async (store, test = () => true) => (await db(page, store)).filter(test);
  const of = async (words) => { const found = await task(page, words); if (!found) throw new Error(`no hay ${words}`); return found; };
  const kind = async () => { await straight(); const words = await text(page); check(`día ${today}: sin reproches en ${new URL(page.url()).pathname}`, !BLAME.test(words), words.match(BLAME)?.[0] + " ··· " + words.slice(Math.max(0, words.search(BLAME) - 80), words.search(BLAME) + 80)); };
  /** What the records say, counted here with none of the app's code. */
  const evening = async () => {
    const events = await rows("events"), logs = await rows("habitLogs"), rewards = await rows("rewards"), n = `día ${today}`;
    const once = (type, key) => new Set(events.filter((item) => item.type === type).map(key)).size;
    const wanted = [once("task_done", (item) => item.taskId), once("micro_done", (item) => item.stepId ?? item.id), logs.filter((log) => log.state === "done").length];
    await go(page, "/analisis?periodo=este-mes"); const seen = await totals(page); await kind();
    check(`${n}: Análisis cuadra`, seen.length ? String(seen.slice(0, 3)) === String(wanted) : wanted.every((figure) => !figure), `${seen} frente a ${wanted}`);
    if (seen.length) { await go(page, "/analisis/informe?periodo=este-mes"); check(`${n}: el informe dice lo mismo`, String(await totals(page)) === String(seen), `${await totals(page)} / ${seen}`); }
    const total = await pts(page); check(`${n}: los puntos no bajan`, total >= points, `${points} → ${total}`); points = total;
    const twice = rewards.map((item) => `${item.reason}|${item.sourceId}|${item.day}|${item.amount}`).filter((key, index, all) => all.indexOf(key) !== index && !/^step/.test(key)); check(`${n}: ningún premio repetido`, !twice.length, twice.join());
    await go(page, "/ajolote"); const room = await text(page); check(`${n}: el cuarto dice ${total}`, room.replace(/[.\s]/g, " ").split(" ").includes(String(total)), room.slice(0, 300)); await kind();
    // What was written on another day stays as it was.
    for (const record of [...events, ...logs]) { const { rev, ...facts } = record, before = past.get(record.id), now = JSON.stringify(facts); if (before && before.day < today) check(`${n}: el pasado no cambia`, before.now === now, `${before.now} → ${now}`); else past.set(record.id, { now, day: today }); }
    check(`${n}: sin errores`, !errors.length, errors.splice(0).join("\n"));
  };

  await test.step("0, lunes: empezar de cero y un buen día", async () => {
    await clean(page); await go(page, "/"); await shot("vacio"); await kind();
    await btn(page, "No hace falta").click().catch(() => {}); await settled(page);
    await go(page, "/desbloquear", "textarea[id^=soltar]");
    await talk(page, "Tengo que llamar al dentista el jueves, entregar el informe el viernes, comprar bombillas y ordenar el trastero"); await shot("soltar");
    check("nada se guarda sin mirarlo", !(await rows("tasks")).length);
    await btn(last(page), "Guardar todo").click(); await settled(page);
    check("cuatro tareas", (await rows("tasks")).length === 4, JSON.stringify((await rows("tasks")).map((item) => [item.title, item.deadline])));
    const dated = Object.fromEntries((await rows("tasks")).map((item) => [item.title, item.deadline])); check("solo las fechas que se dijeron", !Object.entries(dated).some(([title, date]) => /bombillas|trastero/.test(title) && date), JSON.stringify(dated));
    await go(page, "/habitos"); await habit(page, "Beber agua todos los días"); await habit(page, "Estirar tres veces por semana"); await habit(page, "Regar las plantas cada tres días"); await habit(page, "Sacar la basura los martes y viernes");
    check("cuatro hábitos", (await rows("habits")).length === 4, JSON.stringify((await rows("habits")).map((item) => [item.name, item.plans[0].rule.kind])));
    await go(page, "/habitos?vista=rutinas"); await page.getByLabel("Rutina nueva").fill("Antes de dormir"); await page.keyboard.press("Enter"); await page.waitForURL("**/rutina/*"); await settled(page);
    for (const step of ["Recoger la cocina", "Preparar la ropa", "Leer un rato"]) { await page.getByLabel("Paso nuevo de la rutina").fill(step); await page.keyboard.press("Enter"); await settled(page); }
    await go(page, "/tareas"); await add(page, "Fregar los platos"); await go(page, `/tareas/${(await of(/Fregar/)).id}`); await btn(page, "Terminada").click(); await settled(page);
    await go(page, "/"); await shot("inicio"); await page.locator(".move").getByRole("button", { name: "Empezar" }).click(); await page.waitForURL("**/empezar/**"); await settled(page); await shot("empezar");
    await go(page, "/habitos"); for (const name of ["Beber agua", "Regar las plantas"]) { await btn(page, HABITS + name).first().click(); await settled(page); }
    check("la rutina es de la noche porque lo dice su nombre", (await rows("routines"))[0].part === "evening");
    await shot("habitos"); await go(page, "/calendario"); await shot("calendario"); await evening(); await go(page, "/analisis"); await shot("analisis");
  });

  await test.step("1, martes: poca energía y una rutina a medias", async () => {
    await when(1, "17:30"); await kind();
    const first = await page.locator(".move h2").innerText(), minutes = Number((await page.locator(".move-time strong").first().innerText().catch(() => "0")));
    await page.getByRole("radio", { name: "Baja" }).check(); await settled(page); await shot("poca-energia");
    const small = Number((await page.locator(".move-time strong").first().innerText().catch(() => "0"))); check("con poca energía no pide más", small <= Math.max(minutes, 15), `${first} ${minutes} → ${small}`);
    await btn(page.locator(".move"), "Hazlo más pequeño").click().catch(() => {}); await settled(page); await shot("mas-pequeno");
    const [routine] = await rows("routines"); await go(page, `/habitos/rutina/${routine.id}`); await btn(page, `${HABITS}Recoger la cocina`).first().click(); await settled(page); await shot("rutina-a-medias");
    check("una de tres, sin llamarlo fallo", /1 de 3/.test(await text(page)) && !/fall|incomplet/i.test(await text(page)), await text(page)); await evening();
  });

  await test.step("2, miércoles: se aplaza y cambia lo importante", async () => {
    await when(2, "10:00"); const before = await rows("tasks");
    const title = await page.locator(".move").innerText(); await btn(page.locator(".move"), /^Más/).click(); await shot("menu"); await btn(page, "Ahora no, mañana").click(); await settled(page);
    const moved = (await rows("tasks")).filter((item) => item.postponedUntil); check("aplazada una, con su fecha límite intacta", moved.length === 1 && moved[0].deadline === before.find((item) => item.id === moved[0].id).deadline, `${title} ${JSON.stringify(moved)}`);
    const report = await of(/informe/); await go(page, `/empezar/${report.id}`); await btn(page, "Con esto me vale por hoy").click(); await settled(page); await shot("a-medias");
    check("un avance, no una tarea hecha", (await of(/informe/)).status !== "done" && (await rows("events", (item) => item.type === "partial")).length === 1);
    // One day before it was due: from now on it counts from today.
    await go(page, "/habitos?vista=todos"); await btn(page, `${HABITS}Regar las plantas`).first().click(); await settled(page);
    await when(2, "20:00"); await go(page, "/calendario?vista=semana"); await shot("semana"); await evening();
  });

  await test.step("3, jueves: un aviso que se pierde", async () => {
    await when(3, "08:00"); const phone = await of(/dentista/);
    await go(page, "/habitos?vista=todos"); check("la siguiente vez cuenta desde el día real", /sábado/.test(await page.locator(".habit-row", { hasText: "Regar las plantas" }).first().innerText()), await page.locator(".habit-row", { hasText: "Regar las plantas" }).first().innerText());
    await go(page, "/desbloquear", "textarea[id^=soltar]"); const said = await talk(page, "Recuérdame llamar al dentista a las 12:00"); await shot("aviso"); if (await btn(last(page), /^(Sí|Guardar|Vale)/).count()) { await btn(last(page), /^(Sí|Guardar|Vale)/).first().click(); await settled(page); }
    const all = await rows("tasks", (item) => /dentista/i.test(item.title)); check("no hace otra tarea igual", all.length === 1, `${said} ${JSON.stringify(all.map((item) => [item.title, item.reminder]))}`);
    check("tiene su aviso", all.some((item) => item.reminder?.time === "12:00"), said);
    await context.setOffline(false); await page.goto("about:blank"); await when(3, "18:00"); await shot("aviso-perdido");
    await go(page, "/avisos"); const notices = await rows("notices", (item) => item.recordId === phone.id && item.time === "12:00"); check("un solo aviso, y está en la campana", notices.length === 1, JSON.stringify(await rows("notices"))); await kind(); await shot("campana");
    await go(page, `/tareas/${phone.id}`); await btn(page, "Terminada").click(); await settled(page); await evening();
  });

  await test.step("4, viernes: un proyecto avanza", async () => {
    await when(4, "09:30"); await go(page, "/desbloquear", "textarea[id^=soltar]"); await talk(page, "Quiero organizar la mudanza"); await shot("proyecto-hablando");
    await btn(last(page), /^Guardar/).first().click().catch(() => {}); await settled(page); await shot("proyecto-guardado");
    await go(page, "/tareas?vista=proyectos"); await shot("proyectos"); check("la mudanza está", /Organizar la mudanza/.test(await text(page)) && !/Quiero/.test(await text(page)), await text(page));
    const report = await of(/informe/); await go(page, `/tareas/${report.id}`); await btn(page, "Terminada").click(); await settled(page);
    await go(page, "/habitos"); await btn(page, `${HABITS}Sacar la basura`).first().click(); await settled(page); await btn(page, `${HABITS}Beber agua`).first().click(); await settled(page); await evening();
  });

  await test.step("11, viernes: vuelve después de seis días", async () => {
    const stores = ["tasks", "events", "habitLogs", "rewards", "blocks", "habits"], photo = async () => JSON.stringify(await Promise.all(stores.map((store) => db(page, store)))), before = await photo();
    await when(11, "19:00"); await shot("bienvenida"); await kind();
    check("bienvenida", /Qué bien que estés/.test(await text(page)), await text(page)); check("volver no mueve nada", (await photo()) === before);
    check("una sola cosa que hacer", (await page.locator(".welcome-step").count()) <= 1 && !/\b\d+ (tareas|días|pendientes)/.test(await text(page)));
    check("el ajolote acompaña", (await page.locator(".axolotl").first().getAttribute("class")).includes("with_you"));
    await btn(page, "Ir a Inicio").click(); await settled(page); await shot("inicio-al-volver"); await kind();
    check("como mucho un aviso a la vez", (await page.locator("aside.reminder").count()) <= 1);
    check("no recuerda lo que ya está hecho", !/Mientras no estabas/.test(await text(page)), await text(page));
    const [button, bar] = await page.evaluate(() => [document.querySelector(".move .primary").getBoundingClientRect().bottom, document.querySelector(".floating").getBoundingClientRect().top]); check("nada tapa Empezar", button <= bar, `${button} ${bar}`);
    await go(page, "/avisos"); check("nada de lo hecho queda sin leer", !/Sin leer/.test(await text(page)), await text(page)); await shot("campana-al-volver"); check("la campana no es una avalancha", (await page.locator("main li").count()) <= 8, `${await page.locator("main li").count()}: ${await text(page)}`); await kind();
    await go(page, "/rescate?volver"); await shot("rescate"); await btn(page, "Empezar el repaso").click();
    for (let i = 0; i < 9 && (await btn(page, "Sigue importando").count()); i++) { await btn(page, ["Sigue importando", "Ya no hace falta", "Más adelante"][i % 3]).click(); await settled(page); }
    await btn(page, "Seguir sin tocar ninguno").click().catch(() => {}); await settled(page); await shot("rescate-resumen"); await btn(page, /Aplicar estos cambios|^Seguir$/).first().click(); await settled(page); await shot("rescate-final");
    check("nada se borra", (await rows("tasks")).length === JSON.parse(before)[0].length); check("lo ganado sigue", (await pts(page)) >= points); await evening();
  });

  await test.step("12, sábado: vuelve a ponerse en marcha", async () => {
    await when(12, "11:00"); check("la bienvenida solo sale una vez", !/Qué bien que estés/.test(await text(page))); await kind(); await shot("inicio");
    await page.locator(".move").getByRole("button", { name: "Empezar" }).click().catch(() => {}); await page.waitForURL("**/empezar/**").catch(() => {}); await settled(page); await btn(page, /^Hecho/).first().click(); await settled(page); await shot("hecho");
    await go(page, "/habitos?vista=ritmo"); await shot("ritmo"); await kind(); await go(page, "/calendario?vista=mes"); await shot("mes"); await kind(); await evening();
    await go(page, "/analisis"); await shot("analisis"); await go(page, "/analisis?vista=observaciones"); await shot("observaciones"); await kind(); await go(page, "/ajolote"); await shot("cuarto");
    await go(page, "/desbloquear", "textarea[id^=soltar]"); await talk(page, "¿Qué he hecho esta semana?"); await shot("pregunta"); check("contesta sin juzgar", !BLAME.test(await last(page).innerText()), await last(page).innerText());
    check("las preferencias siguen", (await me(page)).setup === "done"); check("el campo del asistente sigue vacío", (await box(page).inputValue()) === "");
  });
  await context.close();
});
