import { openDB, type IDBPDatabase } from "idb";
import type { ChangeEntry, Changes } from "@/domain/changes";
import { COLLECTIONS, emptySnapshot, type Snapshot } from "@/domain/types";

/** The only door to stored data. Phase 4 can replace it without touching any screen. */
export interface DataStore {
  load(): Promise<{ snapshot: Snapshot; log: ChangeEntry[] }>;
  /** Writes everything or nothing. */
  save(changes: Changes, entry?: ChangeEntry): Promise<void>;
  /** Called when another tab has written something. */
  onExternalChange(listener: () => void): () => void;
}

const LOG = "changeLog";
const LOG_LIMIT = 200;

export function createBrowserStore(name = "organizacion-personal"): DataStore {
  let connection: Promise<IDBPDatabase> | null = null;
  const db = () => (connection ??= openDB(name, 1, {
    upgrade(database) {
      for (const collection of COLLECTIONS) database.createObjectStore(collection, { keyPath: "id" });
      database.createObjectStore(LOG, { keyPath: "id" }).createIndex("at", "at");
    },
  }).catch((error) => { connection = null; throw error; }));
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(name);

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
    async save(changes, entry) {
      const tx = (await db()).transaction([...COLLECTIONS, LOG], "readwrite");
      const work: Promise<unknown>[] = [];
      for (const [collection, records] of Object.entries(changes)) {
        for (const [id, value] of Object.entries(records)) {
          const target = tx.objectStore(collection);
          work.push(value === null ? target.delete(id) : target.put(value));
        }
      }
      if (entry) {
        work.push(tx.objectStore(LOG).put(entry));
        work.push(tx.objectStore(LOG).index("at").getAllKeys().then((keys) => Promise.all(keys.slice(0, -LOG_LIMIT).map((key) => tx.objectStore(LOG).delete(key)))));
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
