import { openDB, type IDBPDatabase, type IDBPTransaction } from "idb";
import type { ChangeEntry, Changes } from "@/domain/changes";
import { upgradeEntry, upgradeMessage, upgradeProject, upgradeTask } from "@/domain/migrate";
import { readable } from "@/domain/integrity";
import { mergeRecords, same } from "@/domain/merge";
import { COLLECTIONS, emptySnapshot, type CollectionName, type Notice, type Snapshot, type Stored } from "@/domain/types";

/** What ties this browser to an account: whose it is, and up to where it has been read. */
export interface Link { user: string; epoch: string | null; since: number; /** Everything was replaced here, so the account starts again. */ reset?: boolean }
/** A record changed here that the account does not have yet. `base` is how it was when both agreed, and `was` the version the account had. */
export interface Unsent { key: string; name: CollectionName; id: string; base: Stored | null; was: string | null }
export interface Sent { name: CollectionName; id: string; rev: string; was: string | null; body: Stored | null }
export interface Received { collection: CollectionName; id: string; rev: string; body: Stored | null; version?: number }

/** The only door to stored data. Accounts do not replace it: the browser keeps everything, and the account a copy. */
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
  // --- The copy in the account (see sync.ts). With no link, nothing of this happens.
  link(): Promise<{ link: Link | null; unsent: number }>;
  /** From now on, what changes is noted to be sent. All there is here is noted too, unless the account already has it. */
  // `recovered`: the account was put back from an old copy. What nobody has touched in it since that version is older than what is here.
  join(user: string, epoch: string, since: number, records: Received[], recovered?: number | null): Promise<void>;
  /** What is waiting to be sent, up to so many records and characters. */
  waiting(most: number, size: number): Promise<Sent[]>;
  /** The account has them. What changed again meanwhile keeps waiting. */
  sent(records: Sent[], epoch?: string): Promise<void>;
  /** Joins what comes from other devices. `whole`: it is everything the account has, and what is not there has been deleted. */
  receive(records: Received[], epoch: string, since: number, whole: boolean): Promise<{ changed: number; gone: CollectionName[]; joined: CollectionName[] }>;
  /** The browser goes on by itself. What it holds stays. */
  unlink(): Promise<void>;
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
const LOG = "changeLog", UNSENT = "unsent", LINK = "link", ACCOUNT = "account";
const keyOf = (name: string, id: string) => `${name}/${id}`;
const LOG_LIMIT = 200;

export function createBrowserStore(name = "organizacion-personal"): DataStore {
  let connection: Promise<IDBPDatabase> | null = null;
  const db = () => (connection ??= openDB(name, 8, {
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
      // Versions 4 to 8 only add: nothing saved before changes.
      if (from < 4) for (const collection of ["habits", "habitLogs", "routines", "routineLogs", "rewards"]) database.createObjectStore(collection, { keyPath: "id" });
      if (from < 5) database.createObjectStore("room", { keyPath: "id" });
      if (from < 6) database.createObjectStore("insights", { keyPath: "id" });
      if (from < 7) database.createObjectStore("notices", { keyPath: "id" });
      if (from < 8) { database.createObjectStore(UNSENT, { keyPath: "key" }); database.createObjectStore(LINK, { keyPath: "id" }); }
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

  const ALL = [...COLLECTIONS, LOG, UNSENT, LINK];
  type Tx = IDBPTransaction<unknown, string[], "readwrite">;
  const linkIn = async (tx: Tx) => (await tx.objectStore(LINK).get(ACCOUNT)) as Link | undefined;
  /** Notes that a record has changed here. The first time, how it was: later changes start from the same place. */
  async function noteChange(tx: Tx, collection: CollectionName, id: string, was: Stored | null, next: Stored | null) {
    if (next?.example || (!next && was?.example)) return;
    const pending = tx.objectStore(UNSENT), key = keyOf(collection, id);
    if (await pending.get(key)) return;
    await pending.put({ key, name: collection, id, base: was, was: was?.rev ?? null } satisfies Unsent);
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
      const tx = (await db()).transaction(ALL, "readwrite") as Tx;
      const work: Promise<unknown>[] = [], result: Joined = { joined: [], gone: [] };
      const touched = Object.entries(changes).flatMap(([name, records]) => Object.entries(records ?? {}).map(([id, value]) => ({ name: name as CollectionName, id, value: value as Stored | null })));
      // Asked for all at once: with nothing changed elsewhere, looking costs one round trip.
      const linked = await linkIn(tx);
      const stored = base || linked ? await Promise.all(touched.map(({ name, id }) => tx.objectStore(name).get(id) as Promise<Stored | undefined>)) : [];
      const found = new Map<string, Stored | null>();
      touched.forEach(({ name, id, value }, index) => {
        const target = tx.objectStore(name), now = stored[index] ?? null, was = (base?.[name]?.[id] ?? null) as Stored | null;
        let next = value;
        if (base && now?.rev !== was?.rev) {
          found.set(`${name}/${id}`, now);
          if (value && now) { next = mergeRecords(was, value, now); result.joined.push(name); }
          else if (value) { next = null; result.gone.push(name); }
        }
        if (linked) work.push(noteChange(tx, name, id, now, next));
        work.push(next === null ? target.delete(id) : target.put(next));
      });
      // Undoing must go back to what the other tab had left, not to what this one remembered.
      const rebased = (entry: ChangeEntry): ChangeEntry => (!found.size || entry.undone ? entry : { ...entry, before: Object.fromEntries(Object.entries(entry.before).map(([name, records]) => [name, Object.fromEntries(Object.entries(records ?? {}).map(([id, record]) => [id, found.has(`${name}/${id}`) ? found.get(`${name}/${id}`) : record]))])) as Changes });
      for (const entry of entries ?? []) work.push(tx.objectStore(LOG).put(rebased(entry)));
      // Sealed at once: whatever was just written survives closing or reloading the page right after.
      if (!linked) tx.commit();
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
      const tx = (await db()).transaction(ALL, "readwrite") as Tx, linked = await linkIn(tx);
      const work: Promise<unknown>[] = [tx.objectStore(LOG).clear(), tx.objectStore(UNSENT).clear()];
      if (linked) work.push(tx.objectStore(LINK).put({ id: ACCOUNT, ...linked, reset: true }));
      for (const collection of COLLECTIONS) {
        const target = tx.objectStore(collection);
        work.push(target.clear(), ...Object.values(snapshot[collection]).map((record) => target.put(record)));
        if (linked) for (const record of Object.values(snapshot[collection])) if (!record.example) work.push(tx.objectStore(UNSENT).put({ key: keyOf(collection, record.id), name: collection, id: record.id, base: null, was: null } satisfies Unsent));
      }
      await Promise.all([...work, tx.done]);
      channel?.postMessage("changed");
    },
    async claim(notices) {
      const tx = (await db()).transaction(["notices", UNSENT, LINK], "readwrite") as Tx, linked = await linkIn(tx), all = tx.objectStore("notices");
      const fresh: Notice[] = [];
      for (const notice of notices) if (!(await all.get(notice.id))) { await all.put(notice); if (linked) await noteChange(tx, "notices", notice.id, null, notice); fresh.push(notice); }
      await tx.done;
      if (fresh.length) channel?.postMessage("changed");
      return fresh;
    },
    async wipe() {
      const tx = (await db()).transaction(ALL, "readwrite");
      await Promise.all([...ALL.map((name) => tx.objectStore(name).clear()), tx.done]);
      channel?.postMessage("wiped");
    },
    async link() {
      const tx = (await db()).transaction([UNSENT, LINK]);
      const [link, unsent] = await Promise.all([tx.objectStore(LINK).get(ACCOUNT) as Promise<Link | undefined>, tx.objectStore(UNSENT).count(), tx.done]);
      return { link: link ?? null, unsent };
    },
    async join(user, epoch, since, records, recovered = null) {
      const tx = (await db()).transaction(ALL, "readwrite") as Tx, pending = tx.objectStore(UNSENT);
      const theirs = new Map(records.map((record) => [keyOf(record.collection, record.id), record]));
      // Signed out, or replaced here, while it was coming.
      if (recovered !== null) { const link = await linkIn(tx); if (!link || link.reset) { await tx.done; return; } }
      await pending.clear();
      for (const name of COLLECTIONS) {
        const target = tx.objectStore(name);
        for (const mine of await target.getAll() as Stored[]) {
          if (mine.example) continue;
          const key = keyOf(name, mine.id), there = theirs.get(key);
          theirs.delete(key);
          if (!there) { await pending.put({ key, name, id: mine.id, base: null, was: null } satisfies Unsent); continue; }
          if (there.rev === mine.rev) continue;
          // Both had it, perhaps from an old copy. The account's counts, and only what it lacks is added.
          const ahead = recovered !== null && (there.version ?? 0) <= recovered;
          const both = there.body && ahead ? mergeRecords(null, mine, there.body) : there.body ? (name === "preferences" || name === "room" ? there.body : mergeRecords(null, there.body, mine)) : mine;
          await target.put(both);
          if (!there.body || !same(both, there.body)) { if (there.body) await target.put({ ...both, rev: crypto.randomUUID() }); await pending.put({ key, name, id: mine.id, base: there.body, was: there.rev } satisfies Unsent); }
        }
      }
      for (const { collection, body } of theirs.values()) if (body) await tx.objectStore(collection).put(body);
      await tx.objectStore(LINK).put({ id: ACCOUNT, user, epoch, since } satisfies Link & { id: string });
      await tx.done;
      channel?.postMessage("changed");
    },
    async waiting(most, size) {
      const tx = (await db()).transaction([...COLLECTIONS, UNSENT]);
      const found: Sent[] = [];
      let long = 0;
      for (const { name: collection, id, was } of await tx.objectStore(UNSENT).getAll(null, most) as Unsent[]) {
        const body = (await tx.objectStore(collection).get(id) as Stored | undefined) ?? null, more = body ? JSON.stringify(body).length : 100;
        if (found.length && long + more > size) break;
        long += more;
        // What is deleted needs a mark too, so nobody takes it for the previous one. Records of long ago may have none.
        found.push({ name: collection, id, was, rev: body?.rev || (body ? `sin-marca-${id}` : crypto.randomUUID()), body });
      }
      await tx.done;
      return found;
    },
    async sent(records, epoch) {
      const tx = (await db()).transaction(ALL, "readwrite") as Tx, pending = tx.objectStore(UNSENT);
      for (const { name: collection, id, rev, body } of records) {
        const now = (await tx.objectStore(collection).get(id) as Stored | undefined) ?? null, key = keyOf(collection, id);
        if (same(now, body)) await pending.delete(key);
        else await pending.put({ key, name: collection, id, base: body, was: rev } satisfies Unsent);
      }
      const link = await linkIn(tx);
      if (epoch && link) await tx.objectStore(LINK).put({ id: ACCOUNT, user: link.user, epoch, since: 0 });
      await tx.done;
    },
    async receive(records, epoch, since, whole) {
      const tx = (await db()).transaction(ALL, "readwrite") as Tx, pending = tx.objectStore(UNSENT), link = await linkIn(tx);
      const result = { changed: 0, gone: [] as CollectionName[], joined: [] as CollectionName[] };
      // Signed out, or replaced here, while it was coming.
      if (!link || link.reset) { await tx.done; return result; }
      if (whole) {
        const there = new Set(records.map((record) => keyOf(record.collection, record.id)));
        for (const name of COLLECTIONS) for (const mine of await tx.objectStore(name).getAll() as Stored[]) {
          const key = keyOf(name, mine.id), waits = await pending.get(key) as Unsent | undefined;
          // What was made here and nobody has seen yet is not something the others deleted.
          if (mine.example || there.has(key) || (waits && !waits.base)) continue;
          await tx.objectStore(name).delete(mine.id); await pending.delete(key); result.changed++;
        }
      }
      for (const { collection, id, rev, body } of records) {
        const target = tx.objectStore(collection), key = keyOf(collection, id), mine = (await target.get(id) as Stored | undefined) ?? null, waits = await pending.get(key) as Unsent | undefined;
        if (mine?.example) continue;
        if (!waits) {
          if (!same(mine, body)) { result.changed++; await (body ? target.put(body) : target.delete(id)); }
          continue;
        }
        // It had arrived, although the answer was lost.
        if (same(mine, body)) { await pending.delete(key); continue; }
        if (rev === waits.was) continue;
        if (!mine) { if (body) await pending.put({ ...waits, base: body, was: rev }); else await pending.delete(key); continue; }
        if (!body) {
          // Changed here, deleted there: it stays deleted. But what was made here again after deleting it is new.
          if (waits.base) { await target.delete(id); await pending.delete(key); result.changed++; result.gone.push(collection); } else await pending.put({ ...waits, was: rev });
          continue;
        }
        await target.put({ ...mergeRecords(waits.base, mine, body), rev: crypto.randomUUID() });
        await pending.put({ ...waits, base: body, was: rev });
        result.changed++; result.joined.push(collection);
      }
      await tx.objectStore(LINK).put({ id: ACCOUNT, user: link.user, epoch, since });
      await tx.done;
      if (result.changed) channel?.postMessage("changed");
      return result;
    },
    async unlink() {
      const tx = (await db()).transaction([UNSENT, LINK], "readwrite");
      await Promise.all([tx.objectStore(UNSENT).clear(), tx.objectStore(LINK).clear(), tx.done]);
      channel?.postMessage("changed");
    },
    onExternalChange(listener) {
      const heard = (event: MessageEvent) => listener(event.data === "wiped");
      channel?.addEventListener("message", heard);
      return () => channel?.removeEventListener("message", heard);
    },
  };
}
