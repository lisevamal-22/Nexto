import type { CollectionName } from "@/domain/types";
import type { DataStore, Received, Sent } from "./store";

/**
 * Keeps this browser and the account the same. The browser always goes first: everything is written here at once, with or without
 * connection, and noted to be sent. Then what others changed is read and joined, and what changed here goes out.
 * Nothing is written over: each record says which version it started from, and the account refuses it if it is no longer that one.
 */
export type Trouble = "signin" | "offline" | "old" | "full" | "unavailable";
export class SyncError extends Error { constructor(readonly trouble: Trouble) { super(`sync: ${trouble}`); this.name = "SyncError"; } }
export interface Pulled { epoch: string; format: number; version: number; recovered?: number | null; records: (Received & { version: number })[] }
export type Pushed = { state: "reset" } | { state: "old" } | { state: "ok"; conflicts: Received[] };
export interface Remote {
  pull(epoch: string | null, since: number): Promise<Pulled>;
  push(epoch: string, records: { collection: CollectionName; id: string; rev: string; was: string | null; body: object | null }[]): Promise<Pushed>;
  empty(): Promise<string>;
}
/** Goes up when an app of before could not read what this one saves. The same as in the copies. */
export const FORMAT = 7;
const BATCH = 300, SIZE = 1_500_000;

const call = async <T>(body: object): Promise<T> => {
  const reply = await fetch("/api/datos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) }).catch(() => { throw new SyncError("offline"); });
  if (reply.ok) return reply.json();
  const { error } = await reply.json().catch(() => ({ error: "" })) as { error?: string };
  throw new SyncError(reply.status === 401 ? "signin" : error === "full" ? "full" : "unavailable");
};
export const remote: Remote = {
  pull: (epoch, since) => call({ do: "pull", epoch, since }),
  push: (epoch, records) => call({ do: "push", epoch, format: FORMAT, records }),
  empty: async () => (await call<{ epoch: string }>({ do: "empty" })).epoch,
};

/** Everything new, in as many turns as needed. Only what is complete is used: half of it would have links to what has not come. */
async function readAll(from: Remote, epoch: string | null, since: number) {
  const records: Received[] = [];
  let now = await from.pull(epoch, since);
  const whole = now.epoch !== epoch, first = now.epoch;
  for (let turn = 0; ; turn++) {
    if (now.format > FORMAT) throw new SyncError("old");
    records.push(...now.records);
    const last = now.records.at(-1)?.version ?? since;
    // Emptied by another device while it was being read: the next time it will be whole.
    if (now.epoch !== first || turn > 2000) throw new SyncError("unavailable");
    if (!now.records.length || last >= now.version) return { records, epoch: first, since: last, whole, recovered: now.recovered ?? null };
    now = await from.pull(first, last);
  }
}

export interface Result { changed: number; gone: CollectionName[]; joined: CollectionName[]; sent: number }
/** One whole round. It is safe to stop at any point and to start again. */
export async function syncOnce(store: DataStore, there: Remote = remote): Promise<Result | null> {
  const total: Result = { changed: 0, gone: [], joined: [], sent: 0 };
  let { link } = await store.link();
  if (!link) return null;
  if (link.reset) { await store.sent([], await there.empty()); link = (await store.link()).link; if (!link) return null; }
  for (let round = 0; round < 6; round++) {
    const news = await readAll(there, link.epoch, link.since);
    const add = ({ changed, gone, joined }: Awaited<ReturnType<DataStore["receive"]>>) => { total.changed += changed; total.gone.push(...gone); total.joined.push(...joined); };
    // Put back from an old copy: what is missing there was not deleted by anybody. It is joined as the first time.
    if (news.whole && news.recovered !== null) { await store.join(link.user, news.epoch, news.since, news.records, news.recovered); total.changed++; }
    else add(await store.receive(news.records, news.epoch, news.since, news.whole));
    let again = false, clashes = 0;
    for (let batch: Sent[]; !again && (batch = await store.waiting(BATCH, SIZE)).length; ) {
      const reply = await there.push(news.epoch, batch.map(({ name, body, ...rest }) => ({ ...rest, collection: name, body })));
      if (reply.state === "old") throw new SyncError("old");
      if (reply.state === "reset") { again = true; break; }
      const refused = new Set(reply.conflicts.map(({ collection, id }) => `${collection}/${id}`)), taken = batch.filter(({ name, id }) => !refused.has(`${name}/${id}`));
      await store.sent(taken);
      total.sent += taken.length;
      // Somebody was quicker: what the account has comes with the refusal, is joined here, and goes out again.
      if (refused.size) { add(await store.receive(reply.conflicts, news.epoch, news.since, false)); if (++clashes > 20) throw new SyncError("unavailable"); }
    }
    if (!again) return total;
    link = (await store.link()).link;
    if (!link || link.reset) return total;
  }
  return total;
}
/** The first time in this browser: what is here and what the account has become one. */
export async function joinAccount(store: DataStore, user: string, there: Remote = remote): Promise<void> {
  const { records, epoch, since } = await readAll(there, null, 0);
  await store.join(user, epoch, since, records);
}
