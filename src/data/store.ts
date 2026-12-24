import { openDB, type IDBPDatabase } from "idb";
import type { ChangeEntry, Changes } from "@/domain/changes";
import { upgradeEntry, upgradeMessage, upgradeProject, upgradeTask } from "@/domain/migrate";
import { COLLECTIONS, emptySnapshot, type Snapshot } from "@/domain/types";

/** The only door to stored data. Phase 4 can replace it without touching any screen. */
export interface DataStore {
  load(): Promise<{ snapshot: Snapshot; log: ChangeEntry[] }>;
  /** Writes everything or nothing. */
  save(changes: Changes, entries?: ChangeEntry[]): Promise<void>;
  /** Swaps all the data for another copy, or changes nothing if it fails. */
  replace(snapshot: Snapshot): Promise<void>;
  /** Called when another tab has written something. */
  onExternalChange(listener: () => void): () => void;
}

const FIRST_COLLECTIONS = ["tasks", "projects", "notes", "messages", "events", "preferences"];
const LOG = "changeLog";
const LOG_LIMIT = 200;

export function createBrowserStore(name = "organizacion-personal"): DataStore {
  let connection: Promise<IDBPDatabase> | null = null;
  const db = () => (connection ??= openDB(name, 6, {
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
      // Versions 4 to 6 only add: nothing saved before changes.
      if (from < 4) for (const collection of ["habits", "habitLogs", "routines", "routineLogs", "rewards"]) database.createObjectStore(collection, { keyPath: "id" });
      if (from < 5) database.createObjectStore("room", { keyPath: "id" });
      if (from < 6) database.createObjectStore("insights", { keyPath: "id" });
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
      const [log] = await Promise.all([
        tx.objectStore(LOG).index("at").getAll() as Promise<ChangeEntry[]>,
        ...COLLECTIONS.map(async (collection) => {
          for (const record of await tx.objectStore(collection).getAll()) snapshot[collection]![record.id] = record;
        }),
      ]);
      await tx.done;
      return { snapshot: snapshot as unknown as Snapshot, log: log!.reverse() };
    },
    async save(changes, entries) {
      const tx = (await db()).transaction([...COLLECTIONS, LOG], "readwrite");
      const work: Promise<unknown>[] = [];
      for (const [collection, records] of Object.entries(changes)) {
        for (const [id, value] of Object.entries(records)) {
          const target = tx.objectStore(collection);
          work.push(value === null ? target.delete(id) : target.put(value));
        }
      }
      for (const entry of entries ?? []) work.push(tx.objectStore(LOG).put(entry));
      // Sealed at once: whatever was just written survives closing or reloading the page right after.
      tx.commit();
      await Promise.all([...work, tx.done]);
      if (entries?.length) await trimLog().catch(() => {});
      channel?.postMessage("changed");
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
    onExternalChange(listener) {
      channel?.addEventListener("message", listener);
      return () => channel?.removeEventListener("message", listener);
    },
  };
}
