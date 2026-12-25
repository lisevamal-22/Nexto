import { openDB, type IDBPDatabase } from "idb";
import type { ChangeEntry, Changes } from "@/domain/changes";
import { upgradeEntry, upgradeMessage, upgradeProject, upgradeTask } from "@/domain/migrate";
import { readable } from "@/domain/integrity";
import { mergeRecords } from "@/domain/merge";
import { COLLECTIONS, emptySnapshot, type CollectionName, type Notice, type Snapshot, type Stored } from "@/domain/types";

/** The only door to stored data. Phase 4 can replace it without touching any screen. */
export interface DataStore {
  /** `apart`: how many records could not be read. They stay where they are. */
  load(): Promise<{ snapshot: Snapshot; log: ChangeEntry[]; apart: number }>;
  /**
   * Writes everything or nothing. `base` holds the records as they were before the changes: if another tab
   * has saved one meanwhile, both changes are joined and the answer says so.
   */
  save(changes: Changes, entries?: ChangeEntry[], base?: Changes): Promise<Joined>;
  /** Everything as it is stored, whatever its version or state. */
  raw(): Promise<string>;
  /** Swaps all the data for another copy, or changes nothing if it fails. */
  replace(snapshot: Snapshot): Promise<void>;
  /** Stores the notices nobody has given yet, in one go, and says which ones they were. Two tabs never get the same. */
  claim(notices: Notice[]): Promise<Notice[]>;
  /** Leaves nothing behind. */
  wipe(): Promise<void>;
  /** Called when another tab has written something, or has deleted everything. */
  onExternalChange(listener: (wiped: boolean) => void): () => void;
}

/** `gone`: it was changed here, but another tab had deleted it, and it stays deleted. */
export interface Joined { joined: CollectionName[]; gone: CollectionName[] }
export type Failure = "denied" | "full" | "newer" | "damaged";
/** Why the data cannot be opened, so the screen says what is really happening. */
export function failureOf(error: unknown): Failure {
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  if (name === "VersionError") return "newer";
  if (name === "QuotaExceededError") return "full";
  // Browsers that do not allow storing: no `indexedDB` at all, or one that refuses to open.
  if (typeof indexedDB === "undefined" || !indexedDB || ["SecurityError", "InvalidStateError", "NotAllowedError"].includes(name)) return "denied";
  return "damaged";
}

const FIRST_COLLECTIONS = ["tasks", "projects", "notes", "messages", "events", "preferences"];
const LOG = "changeLog";
const LOG_LIMIT = 200;

export function createBrowserStore(name = "organizacion-personal"): DataStore {
  let connection: Promise<IDBPDatabase> | null = null;
  const db = () => (connection ??= openDB(name, 7, {
    async upgrade(database, from, _to, tx) {
      if (from < 1) {
        for (const collection of FIRST_COLLECTIONS) database.createObjectStore(collection, { keyPath: "id" });
        database.createObjectStore(LOG, { keyPath: "id" }).createIndex("at", "at");
      }
      if (from < 2) {
        database.createObjectStore("memories", { keyPath: "id" });
        // Phase 1 messages gain the new fields; everything else stays as it was.
        for (let cursor = await tx.objectStore("messages").openCursor(); cursor; cursor = await cursor.continue()) {
          await cursor.update({ block: null, queue: [], suggestions: [], taskId: null, ...cursor.value });
        }
      }
      if (from < 3) {
        const blocks = database.createObjectStore("blocks", { keyPath: "id" });
        const appointments = new Set<string>();
        for (let cursor = await tx.objectStore("tasks").openCursor(); cursor; cursor = await cursor.continue()) {
          const { task, block } = upgradeTask(cursor.value);
          await cursor.update(task);
          if (block) { appointments.add(task.id); await blocks.put(block); }
        }
        let index = 0;
        for (let cursor = await tx.objectStore("projects").openCursor(); cursor; cursor = await cursor.continue()) await cursor.update(upgradeProject(cursor.value, index++));
        for (let cursor = await tx.objectStore("messages").openCursor(); cursor; cursor = await cursor.continue()) await cursor.update(upgradeMessage(cursor.value));
        for (let cursor = await tx.objectStore(LOG).openCursor(); cursor; cursor = await cursor.continue()) await cursor.update(upgradeEntry(cursor.value, appointments));
      }
      // Versions 4 to 7 only add: nothing saved before changes.
      if (from < 4) for (const collection of ["habits", "habitLogs", "routines", "routineLogs", "rewards"]) database.createObjectStore(collection, { keyPath: "id" });
      if (from < 5) database.createObjectStore("room", { keyPath: "id" });
      if (from < 6) database.createObjectStore("insights", { keyPath: "id" });
      if (from < 7) database.createObjectStore("notices", { keyPath: "id" });
    },
    // Another tab needs a newer version: let go so it can continue.
    blocking(_current, _blocked, event) { (event.target as IDBDatabase).close(); connection = null; },
  }).catch((error) => { connection = null; throw error; }));
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(name);

  /** Old entries leave the log apart from the saving itself, so they never hold it back. */
  async function trimLog() {
    const tx = (await db()).transaction(LOG, "readwrite");
    const keys = await tx.store.index("at").getAllKeys();
    await Promise.all([...keys.slice(0, -LOG_LIMIT).map((key) => tx.store.delete(key)), tx.done]);
  }

  return {
    async load() {
      const tx = (await db()).transaction([...COLLECTIONS, LOG]);
      const snapshot = emptySnapshot() as unknown as Record<string, Record<string, { id: string }>>;
      let apart = 0;
      const [log] = await Promise.all([
        tx.objectStore(LOG).index("at").getAll() as Promise<ChangeEntry[]>,
        ...COLLECTIONS.map(async (collection) => {
          for (const record of await tx.objectStore(collection).getAll()) if (readable(collection, record)) snapshot[collection]![record.id] = record; else apart++;
        }),
      ]);
      await tx.done;
      return { snapshot: snapshot as unknown as Snapshot, log: log!.reverse(), apart };
    },
    async save(changes, entries, base) {
      const tx = (await db()).transaction([...COLLECTIONS, LOG], "readwrite");
      const work: Promise<unknown>[] = [], result: Joined = { joined: [], gone: [] };
      const touched = Object.entries(changes).flatMap(([name, records]) => Object.entries(records ?? {}).map(([id, value]) => ({ name: name as CollectionName, id, value: value as Stored | null })));
      // Asked for all at once: with nothing changed elsewhere, looking costs one round trip.
      const stored = base ? await Promise.all(touched.map(({ name, id }) => tx.objectStore(name).get(id) as Promise<Stored | undefined>)) : [];
      const found = new Map<string, Stored | null>();
      touched.forEach(({ name, id, value }, index) => {
        const target = tx.objectStore(name), now = stored[index] ?? null, was = (base?.[name]?.[id] ?? null) as Stored | null;
        let next = value;
        if (base && now?.rev !== was?.rev) {
          found.set(`${name}/${id}`, now);
          if (value && now) { next = mergeRecords(was, value, now); result.joined.push(name); }
          else if (value) { next = null; result.gone.push(name); }
        }
        work.push(next === null ? target.delete(id) : target.put(next));
      });
      // Undoing must go back to what the other tab had left, not to what this one remembered.
      const rebased = (entry: ChangeEntry): ChangeEntry => (!found.size || entry.undone ? entry : { ...entry, before: Object.fromEntries(Object.entries(entry.before).map(([name, records]) => [name, Object.fromEntries(Object.entries(records ?? {}).map(([id, record]) => [id, found.has(`${name}/${id}`) ? found.get(`${name}/${id}`) : record]))])) as Changes });
      for (const entry of entries ?? []) work.push(tx.objectStore(LOG).put(rebased(entry)));
      // Sealed at once: whatever was just written survives closing or reloading the page right after.
      tx.commit();
      await Promise.all([...work, tx.done]);
      if (entries?.length) void trimLog().catch(() => {});
      channel?.postMessage("changed");
      return result;
    },
    async raw() {
      const database = await openDB(name);
      const names = [...database.objectStoreNames];
      const tx = names.length ? database.transaction(names) : null;
      const all = await Promise.all(names.map(async (store) => [store, await tx!.objectStore(store).getAll()] as const));
      const version = database.version;
      database.close();
      return JSON.stringify({ app: "nexto", raw: true, version, data: Object.fromEntries(all) }, null, 1);
    },
    async replace(snapshot) {
      const tx = (await db()).transaction([...COLLECTIONS, LOG], "readwrite");
      const work: Promise<unknown>[] = [tx.objectStore(LOG).clear()];
      for (const collection of COLLECTIONS) {
        const target = tx.objectStore(collection);
        work.push(target.clear(), ...Object.values(snapshot[collection]).map((record) => target.put(record)));
      }
      await Promise.all([...work, tx.done]);
      channel?.postMessage("changed");
    },
    async claim(notices) {
      const tx = (await db()).transaction("notices", "readwrite");
      const fresh: Notice[] = [];
      for (const notice of notices) if (!(await tx.store.get(notice.id))) { await tx.store.put(notice); fresh.push(notice); }
      await tx.done;
      if (fresh.length) channel?.postMessage("changed");
      return fresh;
    },
    async wipe() {
      const tx = (await db()).transaction([...COLLECTIONS, LOG], "readwrite");
      await Promise.all([...[...COLLECTIONS, LOG].map((name) => tx.objectStore(name).clear()), tx.done]);
      channel?.postMessage("wiped");
    },
    onExternalChange(listener) {
      const heard = (event: MessageEvent) => listener(event.data === "wiped");
      channel?.addEventListener("message", heard);
      return () => channel?.removeEventListener("message", heard);
    },
  };
}
