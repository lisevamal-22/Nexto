import { test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { add, box, btn, check, clean, db, go, open, over, PHONE, settled, small, task, talk, text, toast } from "./helpers";

/* Accounts, against the real services of Supabase with an empty database (supabase/local.mjs). Every person is made up. */
const HERE = "http://localhost:3102", STACK = "http://127.0.0.1:3300", KEY = "clave-publica-de-prueba", PASSWORD = "cuatro palabras sueltas";
let count = 0;
const someone = (name) => `${name}-${process.pid}-${Date.now()}-${count++}@example.com`;
const named = (name) => `${name}_${process.pid % 1000}${Date.now() % 1e6}${count++}`;
const sql = (words) => { const done = spawnSync("psql", ["-h", "127.0.0.1", "-p", "3301", "-U", "postgres", "-A", "-t", "-c", words], { encoding: "utf8" }); if (done.status) throw new Error(done.stderr); return done.stdout.trim(); };
/** The last e-mail to somebody, and its link. */
async function mailTo(email) {
  for (let turn = 0; turn < 50; turn++) {
    const found = (await (await fetch(`${STACK}/correo`)).json()).filter(({ to }) => to.includes(email)).at(-1);
    if (found) return { ...found, link: /href="([^"]+)"/.exec(found.body)[1].replace(/&amp;/g, "&") };
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Ningún correo para ${email}`);
}
const auth = (path, body, token, method = "POST") => fetch(`${STACK}/auth/v1${path}`, { method, headers: { apikey: KEY, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
const rest = (path, token, body, method = "POST") => fetch(`${STACK}/rest/v1${path}`, { method, headers: { apikey: KEY, "content-type": "application/json", prefer: "return=representation", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
/** Somebody with an account already confirmed, and their pass to go straight to the database. */
async function person(name) {
  const email = someone(name), handle = named(name);
  await auth("/signup", { email, password: PASSWORD, data: { handle } });
  const { link } = await mailTo(email), token = new URLSearchParams(link.split("#")[1]).get("t");
  await auth("/verify", { type: "signup", token_hash: token });
  const { access_token: pass, user } = await (await auth("/token?grant_type=password", { email, password: PASSWORD })).json();
  return { email, handle, pass, id: user.id };
}
const browse = (browser, options = {}) => open(browser, { baseURL: HERE, ...options });
async function enter(page, email, password = PASSWORD) { await go(page, "/cuenta"); await enterHere(page, email, password); }
async function enterHere(page, email, password = PASSWORD) {
  await page.getByLabel("Tu usuario o tu correo").fill(email); await page.getByLabel("Tu contraseña").fill(password); await btn(page, "Entrar").click();
}
const inside = async (page) => { await page.waitForURL(`${HERE}/`); await upToDate(page); };
/** Nothing left to send, and nothing on its way. */
const upToDate = async (page) => { await settled(page); await page.waitForFunction(() => new Promise((done) => { indexedDB.databases().then(([{ name }]) => { const asked = indexedDB.open(name); asked.onsuccess = () => { const all = asked.result.transaction(["unsent", "link"]), left = all.objectStore("unsent").count(), link = all.objectStore("link").get("account"); all.oncomplete = () => { asked.result.close(); done(left.result === 0 && !!link.result?.since); }; }; }); }), null, { timeout: 15_000 }); await settled(page); };
const sync = async (page) => { await settled(page); await page.clock.runFor(2_000); await upToDate(page); };
/** Comes back to the app, as when the phone is picked up again. */
const look = async (page) => { await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await page.clock.runFor(100); await page.waitForTimeout(400); await upToDate(page); };

test("crear la cuenta, confirmar el correo y tener lo mismo en el móvil", async ({ browser }) => {
  const email = someone("ana"), [one, pc, errors] = await browse(browser);
  await go(pc, "/tareas"); check("sin entrar no se ve nada de dentro", /Entrar en Nexto/.test(await text(pc)) && !(await pc.locator(".sidebar").count()));
  await pc.getByRole("link", { name: "Crear una cuenta" }).click(); await pc.waitForURL(/ver=crear/); await settled(pc);
  const handle = named("ana"); await pc.getByLabel("Tu nombre de usuario").fill(`@${handle.toUpperCase()}`); check("el usuario, siempre en minúscula", (await pc.getByLabel("Tu nombre de usuario").inputValue()) === handle);
  await pc.getByLabel("Tu correo").fill(email); await pc.getByLabel("Tu contraseña").fill("corta"); await btn(pc, "Crear la cuenta").click();
  check("contraseña corta: dice cuánto", /entre 10 y 72/.test(await pc.getByRole("alert").filter({ hasText: /./ }).innerText()));
  await pc.getByLabel("Tu contraseña").fill(PASSWORD); await btn(pc, "Crear la cuenta").click(); await pc.getByText("Mira tu correo.").waitFor();
  await enter(pc, email); await pc.getByText(/Falta confirmar/).waitFor();
  const mail = await mailTo(email); check("correo en español, con el enlace tras la almohadilla", /Confirma tu correo/.test(mail.body) && /\/cuenta\/enlace#c=signup&t=/.test(mail.link), mail.link);
  await pc.goto(mail.link); await btn(pc, "Confirmar y entrar").waitFor(); check("el enlace no queda en la dirección", !pc.url().includes("t="), pc.url());
  await btn(pc, "Confirmar y entrar").click(); await inside(pc); check("lo dice", /ya estás dentro/i.test(await toast(pc)));
  check("el usuario queda guardado", sql(`select h.handle from private.handles h join auth.users u on u.id = h.user_id where u.email = '${email}'`) === handle);
  await go(pc, "/tareas"); await add(pc, "Pedir cita en el dentista"); await sync(pc);
  const [two, phone, more] = await browse(browser, PHONE); await enter(phone, `@${handle}`); await inside(phone);
  check("aparece en el móvil", !!(await task(phone, /dentista/)) && !/ejemplo/i.test(await text(phone))); check("los ejemplos no se mezclan", (await db(phone, "tasks")).every((item) => !item.example));
  await go(phone, "/tareas"); await add(phone, "Comprar pan"); await sync(phone); await look(pc); check("y del móvil al ordenador, sin recargar", !!(await task(pc, /pan/)));
  // The same task in both, each its own thing.
  const { id } = await task(pc, /dentista/); await go(pc, `/tareas/${id}`); await go(phone, `/tareas/${id}`);
  await pc.getByLabel("Título").fill("Pedir cita en el dentista nuevo"); await pc.getByLabel("Título").blur(); await sync(pc);
  await phone.locator("#notas").evaluate((item) => { for (let fold = item.closest("details"); fold; fold = fold.parentElement.closest("details")) fold.open = true; }); await phone.locator("#notas").fill("Preguntar por la limpieza"); await phone.locator("#notas").blur(); await sync(phone); await look(pc);
  for (const [name, page] of [["ordenador", pc], ["móvil", phone]]) { const now = await task(page, /dentista/); check(`cada cambio se conserva en ${name}`, /nuevo/.test(now.title) && /limpieza/.test(now.notes), JSON.stringify([now.title, now.notes])); }
  // The session is out of reach for the page.
  check("ninguna página puede leer la sesión", !(await pc.evaluate(() => document.cookie + JSON.stringify(localStorage))).includes("eyJ"));
  check("sin errores", ![...errors, ...more].filter((line) => !/status of 40[01]/.test(line)).length, [...errors, ...more].join("\n")); await one.close(); await two.close();
});

test("un nombre de usuario es de una sola persona, y no descubre su correo", async ({ browser, request }) => {
  const eva = await person("eva"), post = (data) => request.post(`${HERE}/api/cuenta`, { data, headers: { origin: HERE }, failOnStatusCode: false });
  const create = (handle, email = someone("ivo")) => post({ do: "create", email, password: PASSWORD, handle, keep: false }), said = async (reply) => (await reply.json()).error;
  check("cogido", (await said(await create(eva.handle))) === "taken"); check("reservado", (await said(await create("soporte"))) === "taken"); check("con mayúsculas o espacios, no", (await said(await create("Ana Ruiz"))) === "handle");
  // Asking twice before confirming is not a clash with oneself.
  const email = someone("ivo"), mine = named("ivo"); await create(mine, email); check("repetir sin haber confirmado", (await said(await create(mine, email))) !== "taken"); check("pero otra persona, no", (await said(await create(mine))) === "taken");
  const ask = async (password, handle = eva.handle) => (await rest("/rpc/email_for", null, { p_handle: handle, p_password: password })).text();
  check("con la contraseña, sí", (await ask(PASSWORD)).includes(eva.email)); check("sin ella, ni si existe", (await ask("no es esta clave")) === (await ask("no es esta clave", "nadie_asi")));
  for (let turn = 0; turn < 40; turn++) await ask("probando"); check("y probar se corta también yendo directo", !(await ask(PASSWORD)).includes(eva.email));
  const [context, page] = await browse(browser); await enter(page, "nadie_asi"); await page.getByText("no coinciden").waitFor(); await context.close();
});

test("dejar la sesión iniciada, o que se cierre con el navegador", async ({ browser }) => {
  const { email, handle } = await person("bea"), session = async (context) => (await context.cookies()).find(({ name }) => name === "nexto-sesion");
  /** Closing the browser: only what has no date is forgotten. */
  const close = async (context) => { const left = (await context.cookies()).filter(({ expires }) => expires > 0); await context.clearCookies(); await context.addCookies(left); };
  const [context, page] = await browse(browser); await go(page, "/cuenta"); await page.getByLabel("Dejar la sesión iniciada").check(); await enterHere(page, handle); await inside(page); await go(page, "/tareas"); await add(page, "Llamar a Bea"); await sync(page);
  check("la cookie dura", (await session(context)).expires > Date.now() / 1000 + 50 * 86_400); await close(context); await go(page, "/tareas"); check("vuelve y sigue dentro", /Llamar a Bea/.test(await text(page)));
  await go(page, "/configuracion/datos"); check("dice quién es", (await page.locator("#cuenta").innerText()).includes(`@${handle}`)); await context.close();
  const [other, lent] = await browse(browser); await enter(lent, email); await inside(lent); check("esta no dura", (await session(other)).expires === -1); await go(lent, "/tareas"); check("recargar no la cierra", /Llamar a Bea/.test(await text(lent)));
  await close(other); await lent.goto("/tareas"); await lent.waitForURL(`${HERE}/cuenta`); await lent.waitForSelector("h1"); await settled(lent); check("al volver hay que entrar, y aquí no queda nada", !(await task(lent, /Bea/))); await enterHere(lent, email); await inside(lent); check("y al entrar vuelve todo", !!(await task(lent, /Bea/))); await other.close();
});

test("sin conexión se sigue, y al volver se envía", async ({ browser }) => {
  const { email } = await person("leo"), [context, page] = await browse(browser);
  await enter(page, email); await inside(page); await go(page, "/tareas");
  await context.setOffline(true); await add(page, "Apuntado en el metro"); await page.clock.runFor(2_000); await page.waitForTimeout(300);
  check("se guarda aquí", !!(await task(page, /metro/))); check("y espera", (await db(page, "unsent")).length > 0); check("sin asustar", (await page.locator(".toast").count()) === 0 || !/error|fall/i.test(await toast(page)));
  await context.setOffline(false); await page.evaluate(() => dispatchEvent(new Event("online"))); await sync(page);
  check("llega al volver", sql(`select count(*) from public.records r join auth.users u on u.id = r.user_id where u.email = '${email}' and body ->> 'title' = 'Apuntado en el metro'`) === "1"); await context.close();
});

test("salir, recuperar la contraseña y borrar la cuenta de verdad", async ({ browser }) => {
  const { email, id } = await person("mar"), [context, page] = await browse(browser);
  await enter(page, email, "otra contraseña cualquiera"); await page.getByText("no coinciden").waitFor();
  await enter(page, email); await inside(page); await go(page, "/tareas"); await add(page, "Renovar el carné"); await sync(page);
  await go(page, "/configuracion/datos"); await page.locator("#cuenta").getByRole("status").filter({ hasText: "Al día" }).waitFor(); check("dice que está al día", /Al día/.test(await page.locator("#cuenta").innerText()), await page.locator("#cuenta").innerText());
  await btn(page, "Salir de la cuenta").click(); await btn(page, "Salir").click(); await page.waitForURL(`${HERE}/cuenta`); await page.waitForSelector("h1"); await settled(page);
  check("aquí no queda nada suyo", !(await task(page, /carné/)));
  // The same answer whether the address has an account or not.
  for (const who of [email, someone("nadie")]) { await go(page, "/cuenta?ver=recuperar"); await page.getByLabel("Tu correo").fill(who); await btn(page, "Enviarme un enlace").click(); check("no dice si existe", /Si esa dirección tiene cuenta/.test(await page.getByRole("status").filter({ hasText: "Mira tu correo" }).innerText())); }
  await page.waitForTimeout(300); const { link } = await mailTo(email); check("es para la contraseña", link.includes("c=recovery"), link);
  await page.goto(link); await btn(page, "Seguir").click(); await page.getByLabel("La nueva").fill("otras cuatro palabras"); await btn(page, "Guardar la contraseña").click(); await inside(page);
  check("y vuelve lo suyo", !!(await task(page, /carné/)));
  check("la antigua ya no vale", (await auth("/token?grant_type=password", { email, password: PASSWORD })).status === 400);
  const [other, second] = await browse(browser); await second.goto(link); await btn(second, "Seguir").click(); await second.getByText("Ese enlace ya no vale").waitFor(); await other.close();
  await go(page, "/configuracion/datos"); await btn(page, "Borrar la cuenta").click(); await page.getByLabel("Tu contraseña").fill("no es esta clave"); await btn(page, "Borrar mi cuenta").click(); await page.getByText("La contraseña no es esa").waitFor();
  await page.getByLabel("Tu contraseña").fill("otras cuatro palabras"); await btn(page, "Borrar mi cuenta").click(); await page.waitForURL(`${HERE}/cuenta`); await page.waitForSelector("h1"); await settled(page);
  check("no queda nada en el servidor", sql(`select (select count(*) from auth.users where id = '${id}') + (select count(*) from public.records where user_id = '${id}') + (select count(*) from public.accounts where user_id = '${id}')`) === "0");
  check("ni en este navegador", !(await task(page, /carné/))); await context.close();
});

test("borrarlo todo y recuperar una copia llegan a los demás aparatos", async ({ browser }) => {
  const { email } = await person("sol"), [one, a] = await browse(browser), [two, b] = await browse(browser);
  await enter(a, email); await inside(a); await go(a, "/tareas"); await add(a, "Lo de antes"); await sync(a); await enter(b, email); await inside(b); check("está en los dos", !!(await task(b, /antes/)));
  await go(a, "/configuracion/datos"); const [file] = await Promise.all([a.waitForEvent("download"), btn(a, "Descargar una copia").click()]), path = await file.path();
  await go(a, "/tareas"); await add(a, "Posterior a la copia"); await sync(a); await look(b); check("llega", !!(await task(b, /Posterior/)));
  await go(a, "/configuracion/datos"); await a.locator("input[type=file][accept*=json]").setInputFiles(path); await btn(a, "Cambiar mis datos").waitFor(); check("avisa de los demás aparatos", /tus otros aparatos/.test(await a.locator("#copia").innerText())); await btn(a, "Cambiar mis datos").click(); await a.getByText("Copia recuperada").waitFor(); await sync(a); await look(b);
  check("el otro queda como la copia", !!(await task(b, /antes/)) && !(await task(b, /Posterior/)));
  await btn(a, "Borrar todo").click(); check("dice que también en la cuenta", /de tu cuenta y de tus otros aparatos/.test(await a.locator("#borrar").innerText())); await btn(a, "Seguir y borrar").click(); await btn(a, "Sí, borrarlo todo").click(); await a.waitForURL(`${HERE}/`); await a.getByRole("heading", { name: "Entrar en Nexto" }).waitFor();
  check("la cuenta queda vacía", sql(`select count(*) from public.records r join auth.users u on u.id = r.user_id where u.email = '${email}' and collection = 'tasks'`) === "0"); await look(b).catch(() => {}); await b.waitForTimeout(500); check("y el otro también", !(await task(b, /antes/))); await one.close(); await two.close();
});

test("nadie puede leer ni tocar lo de otra persona, ni yendo directo a la base de datos", async () => {
  const [eva, ivo] = [await person("eva"), await person("ivo")], own = (id, rev = "1") => ({ collection: "notes", id, rev, was: null, body: { id, text: "secreto de Eva" } });
  const { epoch } = await (await rest("/rpc/pull", eva.pass, { p_epoch: null, p_since: 0 })).json();
  check("escribe lo suyo", (await (await rest("/rpc/push", eva.pass, { p_epoch: epoch, p_format: 7, p_records: [own("n1")] })).json()).state === "ok");
  await rest("/rpc/pull", ivo.pass, { p_epoch: null, p_since: 0 });
  for (const [who, pass] of [["otra persona", ivo.pass], ["alguien sin cuenta", null]]) {
    for (const [name, reply] of [["leer registros", await rest("/records?select=*", pass, undefined, "GET")], ["leer cuentas", await rest("/accounts?select=*", pass, undefined, "GET")], ["cambiar", await rest(`/records?user_id=eq.${eva.id}`, pass, { rev: "robado" }, "PATCH")], ["borrar", await rest(`/records?user_id=eq.${eva.id}`, pass, undefined, "DELETE")], ["escribir a su nombre", await rest("/records", pass, { user_id: eva.id, collection: "notes", id: "colado", rev: "1", version: 9, body: { id: "colado" } })]])
      check(`${who}: ${name}`, !(await reply.text()).includes(eva.id) && (name !== "escribir a su nombre" || reply.status >= 400), String(reply.status));
  }
  check("con la época de otra no entra", (await (await rest("/rpc/push", ivo.pass, { p_epoch: epoch, p_format: 7, p_records: [own("n1", "2")] })).json()).state === "reset");
  for (const name of ["pull", "push", "empty_account", "delete_account", "use_ai", "note_ai", "send_report"]) { const reply = await rest(`/rpc/${name}`, null, {}); check(`sin cuenta no se puede ${name}`, reply.status >= 400, String(reply.status)); }
  for (const name of ["handles", "reports", "ai_usage", "tries", "limits"]) check(`${name} no se ve desde fuera`, (await rest(`/${name}`, eva.pass, undefined, "GET")).status === 404);
  check("una firma inventada no vale", (await rest("/records", `${eva.pass.split(".").slice(0, 2).join(".")}.AAAA`, undefined, "GET")).status === 401);
  check("todo sigue como estaba", sql(`select string_agg(id || rev, ',') from public.records where user_id = '${eva.id}'`) === "n11");
  check("toda tabla a la vista tiene su muro", sql("select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity)") === "0");
  // Two devices write the same record at once: one is refused and gets the other's, nothing is written over.
  const twice = await Promise.all(["a", "b"].map(async (rev) => (await rest("/rpc/push", eva.pass, { p_epoch: epoch, p_format: 7, p_records: [{ ...own("n1", rev), was: "1" }] })).json()));
  check("a la vez, solo entra uno", twice.filter(({ conflicts }) => conflicts.length === 0).length === 1 && twice.filter(({ conflicts }) => conflicts.length === 1).length === 1, JSON.stringify(twice));
});

test("el servidor no se fía de lo que llega", async ({ request }) => {
  const post = (path, data, headers = {}) => request.post(`${HERE}${path}`, { data, headers: { origin: HERE, ...headers }, failOnStatusCode: false });
  check("de otra página, no", (await post("/api/datos", { do: "pull", epoch: null, since: 0 }, { origin: "http://otra.example" })).status() === 403);
  check("sin sesión, no", (await post("/api/datos", { do: "pull", epoch: null, since: 0 })).status() === 401);
  check("sesión inventada, no", (await post("/api/datos", { do: "pull", epoch: null, since: 0 }, { cookie: `nexto-sesion=${Buffer.from(JSON.stringify({ access: "a.b.c", refresh: "x", until: 9e15 })).toString("base64url")}` })).status() === 401);
  check("IA sin cuenta, no", (await post("/api/assistant", { action: "decompose", task: "x" })).status() === 401);
  const { email } = await person("uma"); check("entra", (await post("/api/cuenta", { do: "enter", who: email, password: PASSWORD, keep: false })).ok());
  check("sin la antigua ni enlace, la contraseña no cambia", (await post("/api/cuenta", { do: "password", password: "otra distinta y larga" })).status() === 401);
  const cookies = (await request.storageState()).cookies.find(({ name }) => name === "nexto-sesion"); check("la cookie, cerrada", cookies.httpOnly && cookies.secure && cookies.sameSite === "Strict" && cookies.path === "/api", JSON.stringify({ ...cookies, value: "" }));
  check("colección inventada, no", (await post("/api/datos", { do: "push", epoch: crypto.randomUUID(), format: 7, records: [{ collection: "users", id: "x", rev: "1", was: null, body: { id: "x" } }] })).status() === 400);
  const victim = someone("diana"); let last = 0; for (let turn = 0; turn < 12; turn++) last = (await post("/api/cuenta", { do: "enter", who: victim, password: "probando claves", keep: false })).status(); check("probar claves se corta", last === 429, String(last));
  const health = await request.get(`${HERE}/api/salud`); check("salud", health.ok() && JSON.stringify(Object.keys(await health.json()).sort()) === '["ai","data","ok","version"]' && (await health.json()).data === "ok", await health.text());
  check("fallo del navegador, sin repetir nada", (await post("/api/fallo", { where: "/tareas", what: "TypeError", at_line: "a.js:1:2" })).status() === 204);
});

test("la IA por persona, y contar un problema", async ({ browser }) => {
  const { email, id } = await person("noa"), [context, page] = await browse(browser);
  await enter(page, email); await inside(page); await go(page, "/desbloquear"); await talk(page, "comprar pan"); check("con cuenta, contesta la IA", /Con IA/.test(await page.locator("header").first().innerText()));
  check("cuenta el uso, no lo escrito", sql(`select calls from private.ai_usage where user_id = '${id}'`) === "1");
  sql(`update private.ai_usage set calls = 60 where user_id = '${id}'`); await box(page).fill("y otra cosa importante"); await btn(page, "Ordenar").click(); await page.locator(".composer-error").waitFor();
  check("al llegar al límite lo dice, y no se pierde lo escrito", /límite del día/.test(await page.locator(".composer-error").innerText()) && (await box(page).inputValue()) === "y otra cosa importante");
  await go(page, "/configuracion/datos"); await page.getByRole("radio", { name: "No lo entiendo" }).check(); await page.getByLabel("Cuéntalo con tus palabras").fill("No sé qué es una rutina"); await btn(page, "Enviar").click(); await page.getByText("Gracias por contarlo").waitFor();
  check("llega", sql(`select kind || ':' || text from private.reports where user_id = '${id}'`) === "lio:No sé qué es una rutina");
  const last = (what) => sql(`select ${what} from private.reports where user_id = '${id}' order by at desc limit 1`);
  check("va la versión, y el uso solo si se marca", /^\d+\.\d+\.\d+$/.test(last("details->>'version'")) && !/uso/.test(last("details::text")), last("details::text"));
  await go(page, "/configuracion/datos?que=ia&de=desbloquear"); await page.getByRole("checkbox", { name: /Cómo te está sirviendo/ }).check(); await page.getByLabel("Cuéntalo con tus palabras").fill("Lo puso en otra fecha"); await btn(page, "Enviar").click(); await page.getByText("Gracias por contarlo").waitFor();
  check("lo del asistente llega con su apartado y el resumen", last("kind || (details->>'apartado')") === "iadesbloquear" && /Contestó siempre, una vez/.test(last("details::text")), last("details::text")); await context.close();
});

for (const [name, options] of [["móvil", PHONE], ["ordenador", {}]]) test(`las pantallas de la cuenta se leen y se tocan en ${name}`, async ({ browser }) => {
  const [context, page] = await browse(browser, options);
  for (const path of ["/cuenta", "/cuenta?ver=crear", "/cuenta?ver=recuperar", "/cuenta/enlace", "/privacidad", "/configuracion/datos"]) {
    await go(page, path); await over(page, path); await small(page, path);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze(); check(`accesible ${path}`, !violations.length, JSON.stringify(violations.map(({ id, nodes }) => [id, nodes[0].html])));
  }
  await context.close();
});

test("una copia cifrada se recupera en otra base de datos, y se puede entrar con ella", async () => {
  const { email, pass, id } = await person("eli"), { epoch } = await (await rest("/rpc/pull", pass, { p_epoch: null, p_since: 0 })).json();
  await rest("/rpc/push", pass, { p_epoch: epoch, p_format: 7, p_records: [{ collection: "notes", id: "n", rev: "1", was: null, body: { id: "n", text: "Portal «4471» ñandú" } }] });
  const base = "postgres://postgres@127.0.0.1:3301", name = `ensayo_${Date.now()}`, folder = mkdtempSync(join(tmpdir(), "nexto-copia-"));
  const run = (script, args, url, password = "clave de la copia") => spawnSync(script, args, { encoding: "utf8", env: { ...process.env, DATABASE_URL: url, BACKUP_PASSWORD: password } });
  const made = run("supabase/backup.sh", [folder], `${base}/postgres`), file = made.stdout.trim(); check("se hace", made.status === 0, made.stderr);
  check("no se lee sin la clave", !readFileSync(file).includes("4471") && !readFileSync(file).includes(email));
  check("no se guarda dentro del proyecto", run("supabase/backup.sh", ["e2e/copias"], `${base}/postgres`).status !== 0); rmSync("e2e/copias", { recursive: true, force: true });
  // Another project, empty, with the same tables.
  sql(`create database ${name}`); const shape = spawnSync("bash", ["-c", `pg_dump '${base}/postgres' --schema-only | psql -q -v ON_ERROR_STOP=1 '${base}/${name}'`], { encoding: "utf8" }); check("base nueva", shape.status === 0, shape.stderr);
  check("con otra clave no se abre", run("supabase/restore.sh", [file], `${base}/${name}`, "otra").status !== 0);
  const back = run("supabase/restore.sh", [file], `${base}/${name}`); check("se recupera", back.status === 0 && /Recuperadas \d+ cuentas/.test(back.stdout), back.stderr + back.stdout);
  const there = (words) => spawnSync("psql", [`${base}/${name}`, "-Atc", words], { encoding: "utf8" }).stdout.trim();
  check("con su texto", there(`select body ->> 'text' from public.records where user_id = '${id}'`) === "Portal «4471» ñandú");
  check("y su contraseña, la misma", there(`select encrypted_password from auth.users where id = '${id}'`) === sql(`select encrypted_password from auth.users where id = '${id}'`));
  check("y avisa a los aparatos de que es antigua", there(`select recovered = version and epoch <> '${epoch}' from public.accounts where user_id = '${id}'`) === "t");
  check("no pisa una que ya tiene cuentas", run("supabase/restore.sh", [file], `${base}/${name}`).status !== 0);
  sql(`drop database ${name}`); rmSync(folder, { recursive: true, force: true });
});
