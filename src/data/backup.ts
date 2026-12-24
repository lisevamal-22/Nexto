import { z } from "zod";
import { isDay, isTime } from "@/domain/dates";
import { withRelations } from "@/domain/relations";
import { CATEGORIES, COLLECTIONS, emptySnapshot, SHAPES, TONES, type Snapshot } from "@/domain/types";

/** A copy of everything the user has, as a file they keep. */
const APP = "nexto", VERSION = 3;
export const writeCopy = (snapshot: Snapshot, now: Date) => JSON.stringify({ app: APP, version: VERSION, savedAt: now.toISOString(), data: snapshot }, null, 1);

const id = z.string().min(1).max(100);
const day = z.string().refine(isDay), time = z.string().refine(isTime);
const instant = z.string().refine((value) => !Number.isNaN(Date.parse(value)));
const stored = { id, rev: z.string(), createdAt: z.string(), example: z.boolean() };
const level = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const energy = z.enum(["low", "medium", "high"]);
const amount = z.number().finite().min(0).max(100_000);
const step = z.looseObject({ id, title: z.string(), minutes: amount, doneAt: instant.nullable() });
const repeat = z.object({ kind: z.enum(["weekdays", "every", "monthly"]), days: z.array(z.number().int().min(0).max(6)), every: z.number().int().min(1).max(365), monthDay: z.number().int().min(1).max(31) });
const SCHEMAS = {
  tasks: z.looseObject({ ...stored, title: z.string().min(1), description: z.string(), category: z.enum(CATEGORIES), projectId: id.nullable(), tags: z.array(z.string()), notes: z.string(), priority: level.nullable(), prioritySource: z.enum(["user", "assistant"]).nullable(), deadline: day.nullable(), deadlineConfirmed: z.boolean(), appointment: z.boolean(), estimateMin: amount, actualMin: amount.nullable(), energy, startDifficulty: level, status: z.enum(["inbox", "todo", "doing", "done", "archived"]), postponedUntil: instant.nullable(), microactions: z.array(step), dependsOn: z.array(z.object({ taskId: id, confirmed: z.boolean() })), repeat: repeat.nullable(), completedAt: instant.nullable() }),
  projects: z.looseObject({ ...stored, name: z.string().min(1), description: z.string(), category: z.enum(CATEGORIES).nullable(), shape: z.enum(SHAPES), tone: z.enum(TONES), startDate: day.nullable(), targetDate: day.nullable(), status: z.enum(["proposed", "active", "paused", "done", "archived"]), statusBefore: z.string().nullable(), notes: z.string(), completedAt: instant.nullable(), firstSteps: z.array(z.string()) }),
  blocks: z.looseObject({ ...stored, taskId: id, day, start: time.nullable(), minutes: amount, usual: z.object({ day, start: time.nullable(), minutes: amount }).nullish() }),
  notes: z.looseObject({ ...stored, kind: z.enum(["intention", "concern", "info"]), text: z.string(), firstStep: z.string().nullable() }),
  messages: z.looseObject({ ...stored, role: z.enum(["user", "assistant"]), text: z.string(), itemIds: z.array(z.string()), block: z.looseObject({ type: z.enum(["review", "confirm", "choice", "steps", "next"]), status: z.string() }).nullable(), queue: z.array(z.looseObject({ text: z.string() })), suggestions: z.array(z.looseObject({ label: z.string() })) }),
  events: z.looseObject({ ...stored, type: z.string(), taskId: z.string().nullable(), energy }),
  preferences: z.looseObject({ ...stored, tone: z.enum(["adaptive", "supportive", "direct"]), energy, seeded: z.boolean() }),
  memories: z.looseObject({ ...stored, status: z.enum(["accepted", "dismissed"]) }),
} satisfies Record<keyof Snapshot, z.ZodType>;

/** Null when the file is not a valid copy. It is all or nothing: a half copy would lose things without saying so. */
export function readCopy(text: string): Snapshot | null {
  try {
    const file = JSON.parse(text);
    if (file?.app !== APP || file.version !== VERSION || typeof file.data !== "object") return null;
    const snapshot = emptySnapshot();
    for (const name of COLLECTIONS) {
      const records = z.record(z.string(), SCHEMAS[name]).parse(file.data[name] ?? {});
      if (Object.entries(records).some(([key, record]) => key !== record.id)) return null;
      (snapshot as unknown as Record<string, unknown>)[name] = records;
    }
    // Relations are checked as in any other write.
    const fixed = withRelations(snapshot, { tasks: snapshot.tasks, blocks: snapshot.blocks });
    for (const name of ["tasks", "blocks"] as const) for (const [key, record] of Object.entries(fixed[name] ?? {})) if (record === null) delete snapshot[name][key]; else (snapshot[name] as Record<string, unknown>)[key] = record;
    return snapshot;
  } catch { return null; }
}
