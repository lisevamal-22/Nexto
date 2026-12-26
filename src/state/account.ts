import { askAccount, closeHere, hasServer, readAccount, rememberHere, staysOpen, stillOpen, type Answer, type Asked, type Person } from "@/data/account";
import { joinAccount, SyncError, syncOnce, type Trouble } from "@/data/sync";
import type { CollectionName } from "@/domain/types";
import { hasExamples } from "./selectors";
import type { AppState, Core } from "./types";

export interface Account {
  /** `off`: this installation has no accounts. `out`: it does, and nobody has signed in here. */
  status: "off" | "out" | "on";
  /** False until it is known whether somebody is in. Nothing of theirs is shown before. */
  known: boolean;
  email: string;
  handle: string;
  /** A trial installation, whose data can be deleted. */
  trial: boolean;
  sync: "ok" | "busy" | Trouble;
  /** When both were last the same. */
  at: string | null;
  waiting: number;
}
type AccountSlice = Pick<AppState, "account" | "enterAccount" | "openAccountLink" | "changePassword" | "leaveAccount" | "deleteAccount" | "syncNow" | "report">;
/** What counts as something of the user's own for a message: the rest is joined without a word. */
const SEEN: CollectionName[] = ["tasks", "projects", "habits", "routines", "blocks", "notes"];
const LOCK = "nexto-sync", EVERY = 60_000;

export function accountSlice({ set, get, store, reload, readDoor, onSaved }: Core): AccountSlice & { startAccount(): Promise<void> } {
  let timer: ReturnType<typeof setTimeout> | undefined, running: Promise<void> | null = null, more = false;
  const patch = (over: Partial<Account>) => set((state) => ({ account: { ...state.account, ...over } }));
  const soon = (ms = 1500) => { if (get().account.status !== "on") return; clearTimeout(timer); timer = setTimeout(() => void run(), ms); };
  /** One round at a time in this tab, and in one tab at a time. */
  function run(): Promise<void> {
    if (running) { more = true; return running; }
    return (running = round().finally(() => { running = null; if (more) { more = false; soon(200); } }));
  }
  async function round() {
    const { link } = await store().link();
    if (!link || get().account.status !== "on") return;
    const work = async () => {
      patch({ sync: "busy" });
      try {
        const done = await syncOnce(store());
        if (done?.changed) {
          await reload();
          if (done.gone.some((name) => SEEN.includes(name))) get().notify("Algo que habías cambiado aquí se había borrado en otro aparato, así que se queda borrado.");
          else if (done.joined.some((name) => SEEN.includes(name))) get().notify("También lo habías cambiado en otro aparato. He juntado los dos cambios.");
        }
        patch({ sync: "ok", at: new Date().toISOString() });
      } catch (error) { patch({ sync: error instanceof SyncError ? error.trouble : "unavailable" }); }
      patch({ waiting: (await store().link()).unsent });
    };
    // Without locks (old browsers) two tabs may do the same round. It is only slower: the account refuses what does not match.
    if (!navigator.locks) return work();
    const mine = await navigator.locks.request(LOCK, { ifAvailable: true }, async (lock) => { if (lock) await work(); return !!lock; });
    if (!mine) soon(3000);
  }
  /** After signing in. Null when all went well. */
  async function begin(person: Person, keep: boolean): Promise<string | null> {
    const { link } = await store().link();
    if (link && link.user !== person.id) {
      await askAccount({ do: "leave" });
      return OTHER;
    }
    if (!link) {
      if (hasExamples(get().snapshot)) get().deleteExamples();
      await get().settledSaving();
      try { await joinAccount(store(), person.id); } catch (error) {
        await askAccount({ do: "leave" });
        return error instanceof SyncError && error.trouble === "old" ? OLD : "He entrado, pero no he podido leer tu cuenta. No he cambiado nada aquí. Prueba dentro de un momento.";
      }
      await reload();
    }
    rememberHere(keep);
    patch({ status: "on", known: true, email: person.email, handle: person.handle, sync: "busy" });
    void readDoor(); await run();
    return null;
  }
  addListeners();
  function addListeners() {
    if (typeof document === "undefined") return;
    onSaved(() => soon());
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") soon(0); });
    addEventListener("online", () => soon(0));
    setInterval(() => { if (document.visibilityState === "visible" && get().account.sync !== "signin") soon(0); }, EVERY);
  }
  return {
    account: { status: "off", known: false, email: "", handle: "", trial: false, sync: "ok", at: null, waiting: 0 },
    async startAccount() {
      const { link, unsent } = await store().link(), open = stillOpen();
      // Whoever is still in does not wait for the answer.
      if (link && open) patch({ status: "on", known: true, waiting: unsent });
      const known = await readAccount();
      // Without an answer, what is already joined goes on: it only waits. If the browser was closed without staying in, the door comes first.
      if (!known) return patch(link ? { status: "on", known: true, sync: open ? "offline" : "signin", waiting: unsent } : { status: hasServer() ? "out" : "off", known: true });
      if (!known.on) return patch({ status: "off", known: true });
      // They asked not to stay in, and everything is in the account: nothing of theirs is left here.
      if (link && !known.person && !open && !unsent) return forgetHere();
      patch({ status: link ? "on" : "out", known: !!link || !known.person, trial: known.trial, email: known.person?.email ?? "", handle: known.person?.handle ?? "", waiting: unsent });
      if (link) { if (known.person?.id === link.user) soon(0); else patch({ sync: "signin" }); }
      // The browser lost the data but not the session: it comes back from the account.
      else if (known.person) { await begin(known.person, staysOpen()); patch({ known: true }); }
    },
    async enterAccount(asked) {
      const reply = await askAccount(asked);
      if (reply.error) return { problem: wordsFor(reply, asked.do) };
      if (!reply.person) return { sent: true };
      const problem = await begin(reply.person, "keep" in asked && asked.keep);
      return problem ? { problem, other: problem === OTHER } : { entered: true };
    },
    async openAccountLink(kind, token) {
      const reply = await askAccount({ do: "link", kind, token, keep: staysOpen() });
      if (reply.error || !reply.person) return { problem: wordsFor(reply, "link") };
      const problem = await begin(reply.person, staysOpen());
      return problem ? { problem } : { choose: !!reply.choose };
    },
    async changePassword(password, old) { const reply = await askAccount({ do: "password", password, ...(old === undefined ? {} : { old }) }); return reply.error ? wordsFor(reply, "password") : null; },
    async leaveAccount() {
      clearTimeout(timer); await running;
      // Without an answer the session would still be open: saying otherwise would be a lie, above all on somebody else's computer.
      if ((await askAccount({ do: "leave" })).error) return get().notify("No he podido cerrar la sesión, así que sigue abierta. Prueba cuando haya conexión.");
      return forgetHere();
    },
    async deleteAccount(password) {
      clearTimeout(timer); await running;
      const reply = await askAccount({ do: "delete", password });
      if (reply.error) return wordsFor(reply, "delete");
      await forgetHere();
      return null;
    },
    syncNow: () => run(),
    async report(kind, text, details) { const reply = await askAccount({ do: "report", kind, text, details }); return reply.error ? wordsFor(reply, "report") : null; },
  };
  async function forgetHere() { try { await store().wipe(); } catch { return get().notify("No he podido quitarlos de este navegador. Prueba otra vez."); } localStorage.clear(); sessionStorage.clear(); closeHere(); location.replace("/cuenta"); }
}
const OTHER = "En este navegador están los datos de otra persona. Para no mezclarlos, hay que quitarlos antes. Si tiene cuenta, allí siguen.";
const OLD = "Tu cuenta la ha usado una versión más nueva de Nexto. Recarga la página para tenerla aquí también.";
export const SYNC_WORDS: Record<Trouble, string> = {
  signin: "La sesión ha caducado. Entra otra vez y seguirá donde estaba.", offline: "Sin conexión. Lo que hagas se guarda aquí y se enviará al volver.", old: OLD,
  full: "Tu cuenta está llena. Lo nuevo se guarda solo aquí.", unavailable: "La cuenta no responde ahora. Lo que hagas se guarda aquí y lo intento cada minuto.",
};
function wordsFor({ error }: Answer, doing: Asked["do"]): string {
  switch (error) {
    case "wrong": return doing === "enter" ? "El usuario o la contraseña no coinciden." : "La contraseña no es esa.";
    case "unconfirmed": return "Falta confirmar tu correo. Abre el enlace que te envié.";
    case "closed": return "Ahora solo se entra con invitación.";
    case "weak": case "password": return "La contraseña tiene que tener entre 10 y 72 caracteres, y no ser de las más usadas.";
    case "handle": return "El nombre de usuario tiene entre 3 y 20 letras sin acentos, números, puntos o guiones bajos, y empieza por una letra.";
    case "taken": return "Ese nombre de usuario ya está cogido. Prueba con otro.";
    case "exists": return "Ese correo ya tiene cuenta. Entra con él o recupera la contraseña.";
    case "same": return "Es la misma que ya tenías.";
    case "email": return "Ese correo no parece completo.";
    case "wait": return doing === "report" ? "Ya has enviado muchos hoy. Mañana puedes seguir." : "Demasiados intentos seguidos. Espera un cuarto de hora y prueba otra vez.";
    case "link": return "Ese enlace ya no vale. Pide otro desde la pantalla de entrar.";
    case "signin": return SYNC_WORDS.signin;
    case "offline": return "Sin conexión no puedo hacerlo. Prueba al volver.";
    default: return "No ha funcionado ahora. Prueba dentro de un momento.";
  }
}
