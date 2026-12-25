import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Changes } from "@/domain/changes";
import { emptySnapshot, type Note, type Stored } from "@/domain/types";
import { createBrowserStore, type DataStore, type Received } from "./store";
import { joinAccount, syncOnce, SyncError, type Pushed, type Remote } from "./sync";

/** The account, with the same rules as the function of the database. The real one is tested in e2e/cuenta.spec.js. */
function account() {
  const rows = new Map<string, Received & { version: number }>();
  let version = 0, epoch = "e0", format = 1, recovered: number | null = null;
  // As the database does: the fields come back in another order.
  const turned = (value: unknown): unknown => Array.isArray(value) ? value.map(turned) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.length - b.length || a.localeCompare(b)).map(([key, item]) => [key, turned(item)])) : value;
  const remote: Remote & { rows: typeof rows; drop: number; offline: boolean; newer(): void; copy(): () => void } = {
    rows, drop: 0, offline: false, newer: () => { format = 99; },
    // An old copy put back, as supabase/restore.sh does.
    copy() { const old = structuredClone([...rows]), then = version; return () => { rows.clear(); for (const [key, row] of old) rows.set(key, row); version = then; recovered = then; epoch = `r${count++}`; }; },
    async pull(from, since) { if (remote.offline) throw new SyncError("offline"); const all = [...rows.values()].filter((row) => row.version > (from === epoch ? since : 0)).sort((a, b) => a.version - b.version).slice(0, 7); return { epoch, format, version, recovered, records: structuredClone(all) }; },
    async push(from, records): Promise<Pushed> {
      if (remote.offline) throw new SyncError("offline");
      if (from !== epoch) return { state: "reset" };
      const conflicts: Received[] = [];
      for (const { collection, id, rev, was, body } of records) {
        const key = `${collection}/${id}`, there = rows.get(key), next = turned(body) as Stored | null;
        if (there?.rev === rev && JSON.stringify(there.body) === JSON.stringify(next)) continue;
        if (there && there.rev !== was) { conflicts.push(structuredClone(there)); continue; }
        if (!there && !body) continue;
        rows.set(key, { collection, id, rev, body: next, version: ++version });
      }
      // It was written, but the answer got lost on the way.
      if (remote.drop && remote.drop--) throw new SyncError("offline");
      return { state: "ok", conflicts };
    },
    async empty() { rows.clear(); recovered = null; epoch = `e${++version}`; return epoch; },
  };
  return remote;
}
let count = 0;
const note = (id: string, text: string, over: Partial<Note> = {}): Note => ({ id, rev: `r${count++}`, createdAt: "2026-12-24", example: false, kind: "info", text, firstStep: null, ...over });
const change = async (store: DataStore, id: string, over: Partial<Note> | null) => { const was = (await store.load()).snapshot.notes[id] ?? null; await store.save({ notes: { [id]: over && { ...(was ?? note(id, "")), ...over, rev: `r${count++}` } } } as Changes, [], { notes: { [id]: was } } as Changes); };
const notes = async (store: DataStore) => Object.fromEntries(Object.values((await store.load()).snapshot.notes).map(({ id, text, firstStep }) => [id, firstStep ? `${text}|${firstStep}` : text]));
const left = async (store: DataStore) => (await store.link()).unsent;

let there: ReturnType<typeof account>, a: DataStore, b: DataStore;
beforeEach(async () => { there = account(); a = createBrowserStore(`a${count++}`); b = createBrowserStore(`b${count++}`); });
const both = async () => { await joinAccount(a, "yo", there); await syncOnce(a, there); await joinAccount(b, "yo", there); await syncOnce(b, there); };
const round = async () => { await syncOnce(a, there); await syncOnce(b, there); await syncOnce(a, there); };

describe("la cuenta y el navegador", () => {
  it("sin cuenta no se apunta nada para enviar", async () => { await change(a, "n", { text: "hola" }); expect(await left(a)).toBe(0); expect(await syncOnce(a, there)).toBeNull(); });
  it("lo de aquí sube entero, menos los ejemplos, y aparece en el otro", async () => {
    await a.save({ notes: Object.fromEntries([...Array.from({ length: 30 }, (_, index) => note(`n${index}`, `t${index}`)), note("ej", "ejemplo", { example: true })].map((item) => [item.id, item])) });
    await both();
    expect(Object.keys(await notes(b))).toHaveLength(30); expect(await left(a)).toBe(0); expect((await notes(a)).ej).toBe("ejemplo");
  });
  it("cada uno conserva lo que cambió del mismo dato", async () => {
    await change(a, "n", { text: "uno" }); await both();
    await change(a, "n", { text: "dos" }); await change(b, "n", { firstStep: "llamar" }); await round();
    expect(await notes(a)).toEqual({ n: "dos|llamar" }); expect(await notes(b)).toEqual({ n: "dos|llamar" });
  });
  it("si la base vuelve a una copia antigua, los aparatos devuelven lo posterior", async () => {
    await change(a, "n", { text: "uno" }); await change(a, "m", { text: "igual" }); await both();
    const back = there.copy();
    await change(a, "n", { text: "dos" }); await change(a, "nuevo", { text: "después de la copia" }); await syncOnce(a, there); await change(b, "m", { text: "cambiado en b" });
    back(); await round(); await round();
    // `b` was the last to come back and had the "n" of before: it does not take it back in time.
    for (const one of [a, b]) expect(await notes(one)).toEqual({ n: "dos", m: "cambiado en b", nuevo: "después de la copia" });
    expect(await left(a) + await left(b)).toBe(0);
  });
  it("sin conexión se sigue, y al volver se envía", async () => {
    await both(); there.offline = true;
    await change(a, "n", { text: "en el metro" }); await expect(syncOnce(a, there)).rejects.toThrow("offline"); expect(await left(a)).toBe(1);
    there.offline = false; await round(); expect(await notes(b)).toEqual({ n: "en el metro" }); expect(await left(a)).toBe(0);
  });
  it("si se pierde la respuesta, no se repite ni se pierde", async () => {
    await both(); await change(a, "n", { text: "x" }); there.drop = 1;
    await expect(syncOnce(a, there)).rejects.toThrow(); await change(a, "n", { text: "y" }); await round();
    expect(await notes(a)).toEqual({ n: "y" }); expect(await notes(b)).toEqual({ n: "y" }); expect(there.rows.size).toBe(1);
  });
  it("lo borrado se borra en todos, aunque el otro lo cambiara; y lo que se recupera, vuelve", async () => {
    await change(a, "n", { text: "x" }); await both();
    await change(a, "n", null); await syncOnce(a, there); await change(b, "n", { text: "z" });
    expect((await syncOnce(b, there))!.gone).toEqual(["notes"]); expect(await notes(b)).toEqual({}); expect(there.rows.get("notes/n")!.body).toBeNull();
    await change(a, "n", { text: "de vuelta" }); await round(); expect(await notes(a)).toEqual({ n: "de vuelta" }); expect(await notes(b)).toEqual({ n: "de vuelta" });
  });
  it("borrado aquí mientras otro lo cambiaba: gana borrar", async () => {
    await change(a, "n", { text: "x" }); await both();
    await change(b, "n", { text: "z" }); await syncOnce(b, there); await change(a, "n", null); await round(); expect(await notes(b)).toEqual({}); expect(await notes(a)).toEqual({});
  });
  it("recuperar una copia cambia todos los aparatos, sin perder lo recién hecho en otro", async () => {
    await change(a, "viejo", { text: "v" }); await both();
    await change(b, "nuevo", { text: "aún sin enviar" });
    await a.replace({ ...emptySnapshot(), notes: { copia: note("copia", "c") } }); await round();
    expect(await notes(a)).toEqual({ copia: "c", nuevo: "aún sin enviar" }); expect(await notes(b)).toEqual(await notes(a));
  });
  it("una copia antigua en otro aparato no pisa lo de la cuenta", async () => {
    await change(a, "n", { text: "viejo" }); const old = (await a.load()).snapshot;
    await change(a, "n", { text: "nuevo" }); await b.replace({ ...old, notes: { ...old.notes, propio: note("propio", "solo aquí") } }); await both(); await round();
    expect(await notes(a)).toEqual({ n: "nuevo", propio: "solo aquí" }); expect(await notes(b)).toEqual(await notes(a));
  });
  it("una app antigua no escribe sobre lo de una nueva", async () => { await both(); await change(a, "n", { text: "x" }); there.newer(); await expect(syncOnce(a, there)).rejects.toThrow("old"); expect(await left(a)).toBe(1); });
  it("al salir, los datos se quedan y ya no se envían", async () => { await change(a, "n", { text: "x" }); await both(); await a.unlink(); await change(a, "n", { text: "y" }); expect(await left(a)).toBe(0); expect(await notes(a)).toEqual({ n: "y" }); });
  it("doscientas mezclas al azar acaban iguales en los tres aparatos", async () => {
    let seed = 7; const chance = (top: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * top); };
    const c = createBrowserStore(`c${count++}`); await both(); await joinAccount(c, "yo", there); const all = [a, b, c];
    for (let turn = 0; turn < 200; turn++) {
      const store = all[chance(3)]!, id = `n${chance(6)}`, what = chance(10);
      if (what < 3) await change(store, id, { text: `t${turn}` }); else if (what < 5) await change(store, id, { firstStep: `p${turn}` }); else if (what === 5) await change(store, id, null);
      else { there.drop = chance(8) === 0 ? 1 : 0; await syncOnce(store, there).catch(() => {}); there.drop = 0; }
    }
    for (let turn = 0; turn < 3; turn++) for (const store of all) await syncOnce(store, there);
    const end = await notes(a); expect(await notes(b)).toEqual(end); expect(await notes(c)).toEqual(end); for (const store of all) expect(await left(store)).toBe(0);
    expect(Object.fromEntries([...there.rows.values()].filter(({ body }) => body).map(({ id }) => [id, 1]))).toEqual(Object.fromEntries(Object.keys(end).map((id) => [id, 1])));
  });
});
