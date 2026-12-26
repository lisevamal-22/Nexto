import { addDays, dayOf, mondayOf } from "@/domain/dates";

/**
 * How the app itself is doing: how many times a suggestion was useful, or the assistant had to be corrected.
 * Only totals by week and only in this browser: no titles, hours, screens visited, time spent or days without coming.
 * It is not part of the user's data, so it goes neither to the account nor to copies.
 */
export const COUNTED = ["started", "smaller", "another", "rescue", "listSaved", "listLeft", "undone", "aiOk", "aiFailed"] as const;
export type Counted = (typeof COUNTED)[number];
export type Totals = Partial<Record<Counted, number>>;
interface Usage { off?: boolean; weeks: Record<string, Totals> }
const KEY = "nexto-usage", WEEKS = 12;

export function readUsage(): Usage {
  try {
    const found = JSON.parse(localStorage.getItem(KEY) ?? "null") as Usage | null;
    return found && typeof found === "object" && found.weeks && typeof found.weeks === "object" ? found : { weeks: {} };
  } catch { return { weeks: {} }; }
}
function write(usage: Usage) { try { localStorage.setItem(KEY, JSON.stringify(usage)); } catch { /* It is only a count: without space there is none. */ } }
export function added(usage: Usage, what: Counted, today: string): Usage {
  if (usage.off) return usage;
  const monday = mondayOf(today), oldest = addDays(monday, -7 * (WEEKS - 1));
  const weeks = Object.fromEntries(Object.entries(usage.weeks).filter(([week]) => week >= oldest)), now = weeks[monday] ?? {};
  return { ...usage, weeks: { ...weeks, [monday]: { ...now, [what]: (now[what] ?? 0) + 1 } } };
}
export function count(what: Counted) { const usage = readUsage(); if (!usage.off) write(added(usage, what, dayOf(new Date()))); }
export function totalsOf(usage: Usage): Totals {
  const total: Totals = {};
  for (const week of Object.values(usage.weeks)) for (const what of COUNTED) if (Number.isFinite(week[what])) total[what] = (total[what] ?? 0) + week[what]!;
  return total;
}
export const resetUsage = () => write({ ...(readUsage().off ? { off: true } : {}), weeks: {} });
/** Turning it off also deletes what there was. */
export const keepUsage = (on: boolean) => write(on ? { weeks: {} } : { off: true, weeks: {} });
