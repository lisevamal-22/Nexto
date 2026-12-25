import type { Stored } from "./types";

/**
 * Two tabs changed the same record. Each keeps what it changed since `base`, the version both started from.
 * Only when both changed the very same thing does one win: the last one, `mine`.
 */
type Value = unknown;
type Item = Record<string, Value>;
const isItem = (value: Value): value is Item => typeof value === "object" && value !== null && !Array.isArray(value);
/** The same, whatever the order of their fields: a database may give them back in another one. What is `undefined` is not there. */
export function same(a: Value, b: Value): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((value, index) => same(value, b[index]));
  if (!isItem(a) || !isItem(b)) return false;
  return Object.keys(a).every((key) => same(a[key], b[key])) && Object.keys(b).every((key) => b[key] === undefined || a[key] !== undefined);
}
/** What tells the elements of a list apart: steps, dependencies, the times a habit was noted, its plans. */
const keyOf = (value: Value) => (isItem(value) ? value.id ?? value.taskId ?? value.at ?? value.from : value) as string | number | undefined;

function mergeList(base: Value[], mine: Value[], theirs: Value[]): Value[] | null {
  const all = [base, mine, theirs].map((list) => new Map(list.map((value) => [keyOf(value), value] as const)));
  // Without a clear identity for each element there is nothing safe to join.
  if (all.some((map, index) => map.has(undefined) || map.size !== [base, mine, theirs][index]!.length)) return null;
  const [was, here, there] = all as [Map<unknown, Value>, Map<unknown, Value>, Map<unknown, Value>];
  const kept = mine.flatMap((value) => {
    const key = keyOf(value), other = there.get(key);
    if (other !== undefined) return [isItem(value) && isItem(other) ? mergeItem((was.get(key) ?? {}) as Item, value, other) : value];
    // The other tab removed it. It only comes back if it was changed here.
    return was.has(key) && same(was.get(key), value) ? [] : [value];
  });
  const added = theirs.filter((value) => { const key = keyOf(value); return !here.has(key) && (!was.has(key) || !same(was.get(key), value)); });
  return [...kept, ...added];
}
function mergeItem(base: Item, mine: Item, theirs: Item): Item {
  const result: Item = { ...theirs };
  for (const key of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const [was, here, there] = [base[key], mine[key], theirs[key]];
    if (same(here, was)) continue;
    if (Array.isArray(here) && Array.isArray(there)) { result[key] = mergeList(Array.isArray(was) ? was : [], here, there) ?? here; continue; }
    // What stands in each place of the room.
    if (key === "items" && isItem(here) && isItem(there)) { result[key] = mergeItem(isItem(was) ? was : {}, here, there); continue; }
    if (key in mine) result[key] = here; else delete result[key];
  }
  return result;
}
export const mergeRecords = <T extends Stored>(base: T | null, mine: T, theirs: T): T => ({ ...mergeItem((base ?? {}) as unknown as Item, mine as unknown as Item, theirs as unknown as Item), rev: mine.rev }) as unknown as T;
