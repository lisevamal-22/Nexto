import { test } from "@playwright/test";
import { AI, NOW, box, btn, check, db, last, open, over, settled, small, talk } from "./helpers";
const out = (name) => test.info().outputPath(name);

const LONG = "Mañana tengo que mandar la propuesta a Laura, terminar la presentación, estudiar inglés y ordenar mi cuarto. Estoy agobiada y no sé por dónde empezar";
async function chat(b, mob) {
  const tag = mob ? "390" : "1440";
  const [c, p, errs] = await open(b, mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  await p.goto("/");
  await p.waitForSelector(".move h2");
  await settled(p);
  await over(p, "inicio " + tag);
  await small(p, "inicio " + tag);
  check("esfuerzo en la tarjeta", /esfuerzo/i.test(await p.locator(".move").innerText()));
  // borrar ejemplos
  await btn(p, "Borrar ejemplos").click();
  await settled(p);
  await p.goto("/desbloquear");
  await p.waitForSelector("textarea");
  await talk(p, LONG);
  check("1 cuatro en revisión", (await last(p).locator(".review > ul > li").count()) === 4);
  check("1 nada guardado", (await db(p, "tasks")).length === 0);
  console.log("   ", await last(p).locator(".reply").innerText());
  check("1 fecha marcada", (await last(p).locator(".doubt").count()) === 3);
  await over(p, "revisión " + tag);
  await small(p, "revisión " + tag);
  await last(p).getByLabel("Título").nth(3).fill("Ordenar el escritorio");
  await settled(p);
  await p.reload();
  await p.waitForSelector(".review");
  check("borrador persiste", (await last(p).getByLabel("Título").nth(3).inputValue()) === "Ordenar el escritorio");
  await btn(p, "Guardar todo").click();
  await settled(p);
  const ts = await db(p, "tasks");
  check("1 guardadas sin inventar", ts.length === 4 && ts.every((t) => t.dependsOn.length === 0 && t.priority === null));
  check(
    "2 un solo paso",
    (await p.locator(".thread .move").count()) === 1 && (await p.locator(".review").count()) === 0,
    await last(p)
      .innerText()
      .then((x) => x.replace(/\n+/g, " / ")),
  );
  await over(p, "guardado " + tag);
  await small(p, "guardado " + tag);
  if (!mob) {
    await btn(last(p), "Deshacer").click();
    await settled(p);
    check("deshacer reabre la lista", (await db(p, "tasks")).length === 0 && (await btn(p, "Abrir").count()) === 1);
    await btn(p, "Abrir").click();
    await btn(p, "Guardar todo").click();
    await settled(p);
  }
  const n = (await db(p, "tasks")).length;
  await talk(p, "Todavía no he terminado la presentación");
  check("7 no duplica", (await db(p, "tasks")).length === n && /presentación/.test(await last(p).innerText()), await last(p).locator(".reply").innerText());
  await btn(last(p), "Dividirla en pasos").click();
  await p.waitForSelector(".thread .steps li");
  await settled(p);
  const s0 = await last(p).locator(".steps li").count();
  check("dividir 3 a 6", s0 >= 3 && s0 <= 6, s0);
  await over(p, "pasos " + tag);
  await small(p, "pasos " + tag);
  const first = await last(p).getByLabel("Paso 1", { exact: true }).inputValue();
  await last(p)
    .getByRole("button", { name: /^Bajar/ })
    .first()
    .click();
  await settled(p);
  check("reordena", (await last(p).getByLabel("Paso 2", { exact: true }).inputValue()) === first);
  await last(p)
    .getByRole("button", { name: /^Quitar/ })
    .last()
    .click();
  await settled(p);
  check("quita", (await last(p).locator(".steps li").count()) === s0 - 1);
  await last(p).locator(".step-tools .text-button:enabled").first().click();
  await settled(p);
  check("hace un paso más pequeño", (await last(p).locator(".steps li").count()) === s0);
  await talk(p, "Solo he hecho una parte");
  const ev = await db(p, "events");
  check(
    "5 parcial registrado",
    ev.some((e) => e.type === "partial"),
    await last(p).locator(".reply").innerText(),
  );
  await btn(last(p), "Dejarlo aquí").click();
  await settled(p);
  await p.goto("/");
  await p.waitForSelector(".move h2");
  check("5 se ve en Inicio", /rato|avance|parte/i.test(await p.locator(".day").innerText()), (await p.locator(".day").innerText()).replace(/\n+/g, " / "));
  await p.goto("/desbloquear");
  await p.waitForSelector(".thread");
  // 8 fecha
  await talk(p, "Lo de la propuesta, mejor la semana que viene");
  check("8 confirma", (await last(p).locator(".confirm").count()) === 1);
  const d0 = (await db(p, "tasks")).find((t) => /propuesta/.test(t.title)).deadline;
  await small(p, "confirmar " + tag);
  await btn(last(p), "Dejarlo como está").click();
  await settled(p);
  check("8 sin cambios", (await db(p, "tasks")).find((t) => /propuesta/.test(t.title)).deadline === d0);
  await talk(p, "Lo de la propuesta, mejor la semana que viene");
  await last(p).locator(".confirm .primary").click();
  await settled(p);
  check("8 confirmado cambia", (await db(p, "tasks")).find((t) => /propuesta/.test(t.title)).deadline !== d0);
  // 9
  await talk(p, "Antes de renovar el seguro tengo que buscar la póliza");
  check("9 pregunta", (await last(p).getByText("Esperar a terminar antes").count()) === 1);
  await btn(last(p), "Guardar todo").click();
  await settled(p);
  check(
    "9 no activa",
    (await db(p, "tasks")).every((t) => t.dependsOn.length === 0),
  );
  // 11
  await talk(p, "Tengo que preparar la presentación de marketing");
  if (await btn(last(p), "Guardar todo").count()) {
    await btn(last(p), "Guardar todo").click();
    await settled(p);
  }
  await talk(p, "Ya he terminado la presentación");
  check("11 pregunta cuál", /cuál/.test(await last(p).innerText()), (await last(p).innerText()).replace(/\n+/g, " / "));
  // tono, hipótesis, agobio
  await talk(p, "Sé más directo");
  check("6 tono ofrece fijarlo", /siempre/.test(await last(p).innerText()));
  await btn(last(p), "Sí, siempre").click();
  await settled(p);
  await talk(p, "Igual algún día me mudo");
  check("hipótesis", (await btn(last(p), "Guardar como intención").count()) === 1);
  await btn(last(p), "Solo pensaba en alto").click();
  await talk(p, "¿Cuánto mide un ajolote?");
  check("admite no saber", /demo/.test(await last(p).innerText()));
  await talk(p, "Me concentro mejor por la mañana");
  await last(p).locator(".confirm .primary").click();
  await settled(p);
  check(
    "13 memoria guardada",
    (await db(p, "memories")).some((m) => m.id === "daypart" && m.status === "accepted"),
  );
  await p.goto("/configuracion/asistente#memoria");
  await p.waitForSelector("#memoria");
  await settled(p);
  await over(p, "ajustes " + tag);
  await small(p, "ajustes " + tag);
  await btn(p.locator("#memoria"), "Olvidar").click();
  await settled(p);
  check(
    "13 olvidado",
    (await db(p, "memories")).every((m) => m.status !== "accepted"),
  );
  const dump = JSON.stringify([await db(p, "tasks"), await db(p, "memories"), await db(p, "events"), await db(p, "notes"), await db(p, "preferences")]);
  check("13 emociones no guardadas", !/agobiad|overwhelm|stuck/.test(dump));
  // tareas con pasos
  await p.goto("/tareas");
  await p.waitForSelector("h1");
  await p.goto("/tareas?vista=todas");
  await p.locator(".task-list li").filter({ hasText: " pasos" }).first().getByRole("link").first().click();
  await p.waitForURL("**/tareas/*");
  await p.waitForSelector(".steps li");
  await settled(p);
  await over(p, "tareas " + tag);
  await small(p, "tareas " + tag);
  // borrar historial
  await p.goto("/configuracion/datos");
  await btn(p, "Borrar conversación").click();
  await btn(p, "Borrar conversación").click();
  await settled(p);
  check("historial borrado", (await db(p, "messages")).length === 0);
  const names = await p.evaluate(() =>
    indexedDB.databases().then(
      async (l) =>
        new Promise((r) => {
          const o = indexedDB.open(l[0].name);
          o.onsuccess = () => {
            r([...o.result.objectStoreNames]);
            o.result.close();
          };
        }),
    ),
  );
  const logn = names.find((x) => /log|change/.test(x));
  check("registro sin mensajes", !/no sé por dónde/.test(JSON.stringify(await db(p, logn))), logn);
  check("sin errores chat " + tag, !errs.length, errs.join("\n"));
  await c.close();
}
async function moves(b) {
  const [c, p, errs] = await open(b);
  await p.goto("/");
  await p.waitForSelector(".move h2");
  const seen = [];
  for (let i = 0; i < 3; i++) {
    seen.push(await p.locator(".move-main").innerText());
    await btn(p, "Otra sugerencia").click();
    await settled(p);
  }
  check("3 sin repetir y pregunta", new Set(seen).size === 3 && (await p.getByText("¿Qué te frena más ahora?").isVisible()));
  await settled(p);
  await btn(p, "El tiempo").click();
  await settled(p);
  check("3 usa la respuesta", +(await p.locator(".move-time strong").innerText()) <= 10, await p.locator(".move-reason").innerText());
  const p0 = await p.locator(".move-time strong").innerText();
  await btn(p, "Hazlo más pequeño").click();
  await settled(p);
  check("4 más corto", +(await p.locator(".move-time strong").innerText()) < +p0, p0 + "->" + (await p.locator(".move-time strong").innerText()));
  await btn(p, "Empezar").click();
  await p.waitForURL("**/empezar/**");
  await settled(p);
  await btn(p, "Hecho").click();
  await settled(p);
  check("después de hacer", /continuar o prefieres dejarlo/.test(await p.locator(".focus").innerText()), (await p.locator(".focus").innerText()).replace(/\n+/g, " / "));
  await btn(p, "Continuar").click();
  await btn(p, "Me he atascado").click();
  await p.waitForURL("**/desbloquear");
  await p.waitForSelector(".choices");
  check("atascado lleva a la conversación", (await btn(p, "Hazlo más pequeño").count()) > 0);
  // rescate
  await p.goto("/");
  await p.getByRole("link", { name: "Entrar en modo rescate" }).click();
  await p.waitForURL("**/rescate");
  await settled(p);
  const before = JSON.stringify((await db(p, "tasks")).map((t) => [t.id, t.status, t.postponedUntil]));
  await btn(p, "Empezar el repaso").click();
  await settled(p);
  let k = 0;
  const acts = ["Ya no hace falta", "Más adelante", "Hacerlo más pequeño", "Sigue importando"];
  while (await btn(p, "Sigue importando").count()) {
    await btn(p, acts[k % 4]).click();
    k++;
    await settled(p);
  }
  check("12 siete como mucho", k > 0 && k <= 7, k);
  check("12 nada antes de confirmar", JSON.stringify((await db(p, "tasks")).map((t) => [t.id, t.status, t.postponedUntil])) === before);
  await settled(p);
  await btn(p, "Aplicar estos cambios").click();
  await settled(p);
  check(
    "12 archivada",
    (await db(p, "tasks")).some((t) => t.status === "archived"),
  );
  check("12 un paso", (await p.locator(".move").count()) === 1);
  await btn(p, "Deshacer").click();
  await settled(p);
  check("12 se deshace", JSON.stringify((await db(p, "tasks")).map((t) => [t.id, t.status, t.postponedUntil])) === before);
  check("sin errores moves", !errs.length, errs.join("\n"));
  // vuelta
  const q = await c.newPage();
  q.setDefaultTimeout(8000);
  await q.clock.setSystemTime(new Date(Date.parse(NOW) + 4 * 864e5));
  await q.goto("/");
  await q.waitForSelector(".welcome");
  await settled(q);
  const w = await q.locator(".welcome").innerText();
  check("6 bienvenida sin cuentas", !/\d+ (días|tareas)/.test(w), w.replace(/\n+/g, " / "));
  await q.setViewportSize({ width: 390, height: 844 });
  await settled(q);
  await over(q, "vuelta 390");
  await q.getByRole("button", { name: "Ir a Inicio" }).click();
  await q.waitForSelector(".move");
  await q.reload();
  await q.waitForSelector(".move");
  check("6 solo una vez", (await q.locator(".welcome").count()) === 0);
  await q.goto("/rescate");
  await settled(q);
  await btn(q, "Empezar el repaso").click();
  await settled(q);
  await over(q, "rescate 390");
  await small(q, "rescate 390");
  await btn(q, "Ya no hace falta").click();
  await settled(q);
  await btn(q, "Salir").click();
  await settled(q);
  check("12 salir muestra lo decidido", (await btn(q, "Aplicar estos cambios").count()) === 1);
  await c.close();
}
async function ai(b) {
  const [c, p, errs] = await open(b, { baseURL: AI, viewport: { width: 1200, height: 900 } });
  await p.goto("/desbloquear");
  await p.getByText("Con IA.").waitFor();
  await box(p).fill("texto FALLA comprar pan");
  await btn(p, "Ordenar").click();
  await p.locator(".composer-error").waitFor();
  check("10 conserva el texto", (await box(p).inputValue()) === "texto FALLA comprar pan");
  await btn(p, "Reintentar").click();
  await settled(p);
  await btn(p, "Ordenar sin IA").click();
  await p.waitForSelector(".thread");
  check("10 ordenar sin IA", (await p.locator(".thread > li").count()) === 2);
  await box(p).fill("LENTO");
  await btn(p, "Ordenar").click();
  await btn(p, "Cancelar").waitFor();
  await btn(p, "Cancelar").click();
  await settled(p);
  check("cancelar conserva el texto", (await box(p).inputValue()) === "LENTO" && (await p.locator(".thread > li").count()) === 2);
  await talk(p, "pagar la luz y más cosas");
  check("IA: revisión", (await last(p).locator(".review > ul > li").count()) === 3);
  check("IA: dependencia y fecha dudosa", (await last(p).locator(".doubt").count()) === 2);
  await btn(last(p), "Guardar todo").click();
  await settled(p);
  await talk(p, "mover la presentación al 10 de febrero");
  check(
    "8 IA: espera confirmación",
    (await last(p).locator(".confirm").count()) === 1,
    await last(p)
      .locator(".reply")
      .innerText()
      .catch(() => ""),
  );
  const n0 = (await db(p, "blocks")).length;
  await talk(p, "PLAN pagar la luz");
  const bl = await db(p, "blocks"),
    lz = (await db(p, "tasks")).find((t) => t.title === "Pagar la luz");
  check("IA: planifica", bl.length === n0 + 1 && bl.some((b) => b.taskId === lz.id && b.day === "2027-01-12" && b.start === "10:00"), await last(p).locator(".reply").innerText());
  await talk(p, "PROYECTO viaje");
  check(
    "IA: proyecto espera confirmación",
    (await db(p, "projects")).every((x) => x.name !== "Viaje de prueba"),
  );
  await btn(last(p), "Crear proyecto").click();
  await settled(p);
  check(
    "IA: crea proyecto",
    (await db(p, "projects")).some((x) => x.name === "Viaje de prueba"),
    (await last(p).innerText()).replace(/\n+/g, " / "),
  );
  const bf = JSON.stringify([await db(p, "tasks"), await db(p, "blocks"), await db(p, "projects")]);
  await talk(p, "BASURA");
  check(
    "IA: referencias inventadas no cambian nada",
    bf === JSON.stringify([await db(p, "tasks"), await db(p, "blocks"), await db(p, "projects")]),
    (await last(p).innerText()).replace(/\n+/g, " / "),
  );
  await c.close();
}

test.describe("Asistente", () => {
  test("una conversación entera, en el ordenador", ({ browser }) => chat(browser, false));
  test("una conversación entera, en el móvil", ({ browser }) => chat(browser, true));
  test("siguiente paso, empezar, atascarse y modo rescate", ({ browser }) => moves(browser));
  test("con IA: fallos, esperas, permisos y respuestas inventadas", ({ browser }) => ai(browser));
});
