/*
 * The real services of Supabase on this computer, with an empty database that is thrown away: PostgreSQL, its accounts (auth)
 * and its door to the data (PostgREST), behind one address as in the real one. Nothing here leaves the computer or needs a key.
 *
 *   node supabase/local.mjs            starts at http://127.0.0.1:3300 and stays until it is closed
 *
 * It needs PostgreSQL 16 or later, and either Docker or the two programs in AUTH_BIN (with AUTH_MIGRATIONS) and POSTGREST_BIN.
 * The e-mails it would send are kept at http://127.0.0.1:3300/correo, so the tests can open their links.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.SUPABASE_PORT ?? 3300), PG = PORT + 1, AUTH = PORT + 2, REST = PORT + 3, MAIL = PORT + 4;
const VERSIONS = { auth: "v2.200.0", rest: "v16.8" };
// Made up each time: they only open this database.
const secret = randomBytes(32).toString("hex"), part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
export const signed = (claims) => { const body = `${part({ alg: "HS256", typ: "JWT" })}.${part({ exp: Math.floor(Date.now() / 1000) + 86_400, ...claims })}`; return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`; };
/** The public key of the tests. The real one is given by Supabase. */
const ANON = process.env.SUPABASE_LOCAL_KEY ?? "clave-publica-de-prueba";

const root = process.getuid?.() === 0, children = [], folder = mkdtempSync(path.join(tmpdir(), "nexto-pg-"));
const pgBin = process.env.PG_BIN ?? ["/usr/lib/postgresql/18/bin", "/usr/lib/postgresql/17/bin", "/usr/lib/postgresql/16/bin", "/opt/homebrew/opt/postgresql@17/bin"].find(existsSync) ?? "";
const pg = (name) => path.join(pgBin, name);
/** PostgreSQL refuses to run as the administrator of the computer. */
const asPg = (command, args) => (root ? ["runuser", ["-u", "postgres", "--", command, ...args]] : [command, args]);
const once = (command, args, input) => { const done = spawnSync(command, args, { input, encoding: "utf8" }); if (done.status !== 0) throw new Error(`${command} ${args.join(" ")}\n${done.stderr}`); return done.stdout; };
const keep = (command, args, env = {}) => {
  const child = spawn(command, args, { env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env }, stdio: ["ignore", "ignore", process.env.LOUD ? "inherit" : "ignore"] });
  children.push(child);
  child.on("exit", (code) => { if (!closing) { process.stderr.write(`${path.basename(command)} se ha cerrado (${code})\n`); close(1); } });
};
let closing = false;
function close(code = 0) {
  if (closing) return;
  closing = true;
  // Straight to PostgreSQL: whoever starts it as another person does not always pass the message on.
  try { process.kill(Number(readFileSync(path.join(folder, "postmaster.pid"), "utf8").split("\n")[0]), "SIGQUIT"); } catch { /* It had not started. */ }
  for (const child of children.reverse()) child.kill("SIGTERM");
  setTimeout(() => { rmSync(folder, { recursive: true, force: true }); process.exit(code); }, 700);
}
process.on("SIGINT", () => close()); process.on("SIGTERM", () => close());
const listening = async (port) => { for (let turn = 0; turn < 150; turn++) { if (await new Promise((done) => { const socket = net.connect(port, "127.0.0.1", () => { socket.end(); done(true); }).on("error", () => done(false)); })) return; await new Promise((done) => setTimeout(done, 100)); } throw new Error(`Nada responde en el puerto ${port}`); };
const psql = (sql, base = "postgres") => once(pg("psql"), ["-h", "127.0.0.1", "-p", String(PG), "-U", "postgres", "-d", base, "-v", "ON_ERROR_STOP=1", "-q", "-A", "-t", "-f", "-"], sql);

// --- The database, with the roles Supabase brings
if (root) once("chown", ["postgres", folder]); else chmodSync(folder, 0o700);
once(...asPg(pg("initdb"), ["-D", folder, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-sync"]));
keep(...asPg(pg("postgres"), ["-D", folder, "-p", String(PG), "-h", "127.0.0.1", "-k", folder, "-c", "fsync=off"]));
await listening(PG);
for (let turn = 0; ; turn++) { try { psql("select 1"); break; } catch (error) { if (turn > 50) throw error; await new Promise((done) => setTimeout(done, 100)); } }
psql(`create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login createrole noinherit; create schema auth authorization supabase_auth_admin; grant create on database postgres to supabase_auth_admin;
alter role supabase_auth_admin set search_path = 'auth'; create schema extensions; grant usage on schema auth to anon, authenticated, service_role; grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);

// --- Accounts, with their e-mail caught here
const mails = [];
net.createServer((socket) => {
  let data = null, buffer = "";
  const say = (line) => socket.write(`${line}\r\n`);
  say("220 correo");
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    buffer += chunk.toString("utf8");
    for (let end; (end = buffer.indexOf("\r\n")) >= 0; ) {
      const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
      if (data) { if (line === ".") { mails.push(data.join("\n")); data = null; say("250 vale"); } else data.push(line); continue; }
      const word = line.slice(0, 4).toUpperCase();
      if (word === "DATA") { data = []; say("354 dime"); } else if (word === "QUIT") { say("221 adiós"); socket.end(); } else say(word === "EHLO" ? "250 correo" : "250 vale");
    }
  });
}).listen(MAIL, "127.0.0.1");
/** Quoted-printable, as most e-mail is written. */
const plainMail = (mail) => { const to = /^To: (.*)$/m.exec(mail)?.[1] ?? "", body = mail.slice(mail.indexOf("\n\n")); return { to, body: /quoted-printable/i.test(mail) ? Buffer.from(body.replace(/=\n/g, "").replace(/=([0-9A-F]{2})/g, (_, code) => String.fromCharCode(parseInt(code, 16))), "latin1").toString("utf8") : body }; };
const site = process.env.SITE_URL ?? "http://localhost:3102", own = `http://127.0.0.1:${PORT}`;
const authEnv = {
  GOTRUE_DB_DRIVER: "postgres", DATABASE_URL: `postgres://supabase_auth_admin@127.0.0.1:${PG}/postgres?sslmode=disable`, DB_NAMESPACE: "auth", GOTRUE_API_HOST: "127.0.0.1", PORT: String(AUTH), API_EXTERNAL_URL: own, GOTRUE_SITE_URL: site,
  GOTRUE_JWT_SECRET: secret, GOTRUE_JWT_EXP: process.env.JWT_EXP ?? "3600", GOTRUE_JWT_AUD: "authenticated", GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated", GOTRUE_JWT_ADMIN_ROLES: "service_role",
  GOTRUE_PASSWORD_MIN_LENGTH: "10", GOTRUE_DISABLE_SIGNUP: process.env.SIGNUP_CLOSED ? "true" : "false", GOTRUE_EXTERNAL_EMAIL_ENABLED: "true", GOTRUE_MAILER_AUTOCONFIRM: process.env.WITHOUT_CONFIRMING ? "true" : "false", GOTRUE_SMTP_HOST: "127.0.0.1", GOTRUE_SMTP_PORT: String(MAIL), GOTRUE_SMTP_ADMIN_EMAIL: "nexto@example.com", GOTRUE_SMTP_SENDER_NAME: "Nexto", GOTRUE_SMTP_MAX_FREQUENCY: "0s", GOTRUE_RATE_LIMIT_EMAIL_SENT: "10000",
  GOTRUE_MAILER_TEMPLATES_CONFIRMATION: `${own}/plantilla/confirmation`, GOTRUE_MAILER_TEMPLATES_RECOVERY: `${own}/plantilla/recovery`, GOTRUE_MAILER_TEMPLATES_INVITE: `${own}/plantilla/invite`, GOTRUE_LOG_LEVEL: "error",
};
const restEnv = { PGRST_DB_URI: `postgres://authenticator@127.0.0.1:${PG}/postgres`, PGRST_DB_SCHEMAS: "public", PGRST_DB_ANON_ROLE: "anon", PGRST_JWT_SECRET: secret, PGRST_JWT_AUD: "authenticated", PGRST_SERVER_HOST: "127.0.0.1", PGRST_SERVER_PORT: String(REST), PGRST_LOG_LEVEL: "error" };
const docker = (image, env, command = []) => ["docker", ["run", "--rm", "--network", "host", ...Object.entries(env).flatMap(([name, value]) => ["-e", `${name}=${value}`]), image, ...command]];
const authImage = `public.ecr.aws/supabase/gotrue:${VERSIONS.auth}`;

// The address the rest of the world sees, as in Supabase: one door, with its public key.
http.createServer((request, reply) => {
  const url = new URL(request.url, own), template = /^\/plantilla\/(confirmation|recovery|invite)$/.exec(url.pathname)?.[1];
  if (template) return void reply.end(readFileSync(path.join(here, "templates", `${template}.html`)));
  if (url.pathname === "/correo") return void reply.end(JSON.stringify(mails.map(plainMail)));
  if (url.pathname === "/preparado") return void reply.writeHead(ready ? 200 : 503).end();
  const to = url.pathname.startsWith("/auth/v1/") ? [AUTH, url.pathname.slice(8)] : url.pathname.startsWith("/rest/v1/") ? [REST, url.pathname.slice(8)] : null;
  if (!to) return void reply.writeHead(404).end();
  if (request.headers.apikey !== ANON) return void reply.writeHead(401).end('{"message":"No API key found in request"}');
  const asked = http.request({ host: "127.0.0.1", port: to[0], path: to[1] + url.search, method: request.method, headers: { ...request.headers, host: `127.0.0.1:${to[0]}` } }, (answer) => { reply.writeHead(answer.statusCode, answer.headers); answer.pipe(reply); });
  asked.on("error", () => reply.writeHead(502).end()); request.pipe(asked);
}).listen(PORT, "127.0.0.1");
let ready = false;

if (process.env.AUTH_BIN) { const env = { PATH: process.env.PATH, ...authEnv, GOTRUE_DB_MIGRATIONS_PATH: process.env.AUTH_MIGRATIONS }; const done = spawnSync(process.env.AUTH_BIN, ["migrate"], { env, encoding: "utf8" }); if (done.status !== 0) throw new Error(done.stderr + done.stdout); keep(process.env.AUTH_BIN, ["serve"], env); }
else { once(...docker(authImage, authEnv, ["auth", "migrate"])); keep(...docker(authImage, authEnv)); }
await listening(AUTH);

// --- What is ours, in order, as it will be done in the real one
for (const file of readdirSync(path.join(here, "migrations")).sort()) psql(`begin;\n${readFileSync(path.join(here, "migrations", file), "utf8")}\ncommit;`);
if (process.env.POSTGREST_BIN) keep(process.env.POSTGREST_BIN, [], restEnv); else keep(...docker(`public.ecr.aws/supabase/postgrest:${VERSIONS.rest}`, restEnv));
await listening(REST);
ready = true;
process.stdout.write(`Supabase de prueba en ${own}. Base de datos: postgres://postgres@127.0.0.1:${PG}/postgres\n`);
