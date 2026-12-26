import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { btn, calm, check, db, go, open, over, PHONE, settled, small, talk, task, text } from "./helpers";

test("cómo te está sirviendo: cuenta aquí, no sale y se apaga", async ({ browser }) => {
  const [context, page, errors] = await open(browser), sent = [];
  page.on("request", (request) => { if (request.method() !== "GET") sent.push(`${request.url()} ${request.postData() ?? ""}`); });
  await calm(page);
  await talk(page, "Tengo que preparar el taller, comprar pan y llamar al banco");
  await go(page, "/configuracion/datos"); await page.getByText("Más opciones").first().click();
  const box = page.locator("#uso"), usage = () => page.evaluate(() => localStorage.getItem("nexto-usage"));
  check("sin nada guardado, nada que contar", /Todavía no hay nada/.test(await box.innerText()), await box.innerText());
  await go(page, "/desbloquear", "textarea"); await page.getByRole("button", { name: /^Guardar/ }).first().click(); await settled(page);
  await go(page, "/", ".move h2"); await btn(page, "Otra sugerencia").click(); await btn(page, "Empezar").click(); await page.waitForURL("**/empezar/**");
  await go(page, "/configuracion/datos"); await page.getByText("Más opciones").first().click();
  const said = await box.innerText();
  check("lo dice en frases", /Lo empezaste una vez, pediste otro una vez/.test(said) && /3 cosas, sin cambiar nada/.test(said) && /Guardaste 1/.test(said), said);
  check("no lleva títulos ni horas", !/taller|pan|banco|T\d\d:/.test(await usage()), await usage());
  check("no viaja con la copia", !Object.keys(await page.evaluate(async () => Object.fromEntries((await indexedDB.databases()).map(({ name }) => [name, 1])))).includes("nexto-usage"));
  await box.getByRole("checkbox").uncheck();
  check("apagada, no queda nada", (await usage()) === '{"off":true,"weeks":{}}', await usage());
  await go(page, "/", ".move h2"); await btn(page, "Otra sugerencia").click();
  check("apagada, no cuenta", (await usage()) === '{"off":true,"weeks":{}}', await usage());
  check("no se envía nada a ningún sitio", !sent.some((line) => /usage|uso|started/.test(line)), sent.join("\n"));
  check("sin errores", !errors.length, errors.join("\n"));
  await context.close();
});

test("contar algo de Nexto sin cuenta: se guarda, se descarga y se borra", async ({ browser }) => {
  const [context, page, errors] = await open(browser, { ...PHONE, acceptDownloads: true });
  await calm(page);
  await go(page, "/configuracion/datos?que=ia&de=desbloquear#contar");
  const box = page.locator("#contar");
  check("llega con lo que ya se sabía", (await box.getByRole("radio", { name: "El asistente se ha equivocado" }).isChecked()) && (await box.getByLabel("Dónde pasa").inputValue()) === "desbloquear");
  check("dice que no se envía", /no hay a quién enviarlo/.test(await box.innerText()), await box.innerText());
  check("el uso va apagado", !(await box.getByRole("checkbox", { name: /Cómo te está sirviendo/ }).isChecked()));
  await box.getByLabel("Cuéntalo con tus palabras").fill("Entendió que el pan era un proyecto"); await btn(box, "Guardar").click(); await settled(page);
  check("queda a la vista", /Guardados aquí/.test(await box.innerText()) && /pan era un proyecto/.test(await box.innerText()));
  const [file] = await Promise.all([page.waitForEvent("download"), btn(box, "Descargarlos").click()]), [saved] = JSON.parse(readFileSync(await file.path(), "utf8"));
  check("con el apartado y la versión, y nada de las tareas", saved.details.apartado === "desbloquear" && /^\d+\.\d+\.\d+$/.test(saved.details.version) && !Object.keys(saved.details).some((key) => /uso/.test(key)), JSON.stringify(saved));
  await over(page, "contar"); await small(page, "contar");
  await box.getByRole("button", { name: /^Borrar el comentario/ }).click();
  check("se borra", !/Guardados aquí/.test(await box.innerText()));
  check("sin errores", !errors.length, errors.join("\n"));
  await context.close();
});

test("una corrección repetida pregunta antes de ser costumbre", async ({ browser }) => {
  const [context, page, errors] = await open(browser);
  await calm(page);
  const memories = async () => (await db(page, "memories")).filter((memory) => /^category:/.test(memory.id));
  for (const [index, [words, which]] of [["Tengo que llevar las sillas al taller", /sillas/], ["Tengo que pagar la luz del taller", /luz/], ["Tengo que pintar la puerta del taller", /puerta/]].entries()) {
    await go(page, "/desbloquear", "textarea[id^=soltar]"); await talk(page, words);
    const saved = await task(page, which);
    check(`${index + 1}: se entiende como siempre`, saved?.category !== "Trabajo", saved?.category);
    await go(page, `/tareas/${saved.id}`); await page.locator("details", { has: page.locator("#area") }).evaluateAll((all) => all.forEach((item) => (item.open = true))); await page.locator("#area").selectOption("Trabajo"); await settled(page);
    check(`${index + 1}: no se guarda ninguna costumbre`, !(await memories()).length);
  }
  await go(page, "/configuracion/asistente");
  const box = page.locator("#memoria");
  check("lo pregunta con lo que ha visto", /Lo de «taller» va en Trabajo/.test(await box.innerText()) && /cambiado así 3 veces/.test(await box.innerText()), await box.innerText());
  await btn(box, "Sí").click(); await settled(page);
  check("aceptada, se guarda", (await memories())[0]?.value === "Trabajo");
  await go(page, "/desbloquear", "textarea[id^=soltar]"); await talk(page, "Tengo que barrer el taller");
  check("y desde entonces va ahí", (await task(page, /[Bb]arrer/))?.category === "Trabajo");
  check("sin errores", !errors.length, errors.join("\n"));
  await context.close();
});

test("solo por estos días: se ofrece, se ve hasta cuándo y se acaba solo", async ({ browser }) => {
  const [context, page, errors] = await open(browser, PHONE);
  await calm(page);
  await go(page, "/desbloquear", "textarea[id^=soltar]"); await talk(page, "Esta semana estoy agotada");
  const now = async () => (await db(page, "memories")).find((memory) => memory.id === "now");
  check("decirlo no guarda nada", !(await now()));
  await page.getByRole("button", { name: /^Tenerlo en cuenta hasta/ }).click(); await settled(page);
  check("al aceptar, con su final", (await now())?.value === "tired" && (await now())?.until === "2026-12-27", JSON.stringify(await now()));
  await go(page, "/configuracion/tiempo");
  const box = page.locator("#estos-dias");
  check("se ve en Tu tiempo", /Hasta el domingo, incluido/.test(await box.innerText()) && (await box.getByRole("radio", { name: "Voy con menos energía" }).isChecked()), await box.innerText());
  await over(page, "estos días"); await small(page, "estos días");
  await page.clock.setSystemTime(new Date("2026-12-28T10:00:00+01:00")); await go(page, "/configuracion/tiempo");
  check("pasado el día, todo como siempre", await box.getByRole("radio", { name: "Como siempre" }).isChecked());
  await box.getByRole("radio", { name: "Tengo poco tiempo" }).click(); await settled(page); await box.getByRole("radio", { name: "Como siempre" }).click(); await settled(page);
  check("quitarlo a mano también", !(await now()), await text(page));
  check("sin errores", !errors.length, errors.join("\n"));
  await context.close();
});
