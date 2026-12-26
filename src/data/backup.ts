import * as z from "@/domain/zod";
import { isDay, isTime } from "@/domain/dates";
import { overlay } from "@/domain/changes";
import { cleanPreferences } from "@/domain/preferences";
import { withRelations } from "@/domain/relations";
import { CATEGORIES, COLLECTIONS, emptySnapshot, NOTICE_KINDS, PLACES, REWARD_REASONS, SHAPES, TONES, type Snapshot } from "@/domain/types";

/** A copy of everything the user has, as a file they keep. */
const APP = "nexto", VERSION = 7, READABLE = [3, 4, 5, 6, 7];
export const writeCopy = (snapshot: Snapshot, now: Date) => JSON.stringify({ app: APP, version: VERSION, savedAt: now.toISOString(), data: snapshot }, null, 1);

const id = z.string().min(1).max(100);
const day = z.string().refine(isDay), time = z.string().refine(isTime);
const instant = z.string().refine((value) => !Number.isNaN(Date.parse(value)));
const stored = { id, rev: z.string(), createdAt: z.string(), example: z.boolean() };
const level = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const energy = z.enum(["low", "medium", "high"]);
const amount = z.number().finite().min(0).max(100_000);
const step = z.looseObject({ id, title: z.string(), minutes: amount, doneAt: instant.nullable() });
const repeat = z.object({ kind: z.enum(["weekdays", "every", "monthly"]), days: z.array(z.number().int().min(0).max(6)), every: z.number().int().min(1).max(365), monthDay: z.number().int().min(1).max(31), each: z.number().int().min(1).max(60).optional() });
const weekdays = z.array(z.number().int().min(0).max(6));
const measure = z.object({ target: z.number().positive().max(100_000), unit: z.string().min(1) });
const versions = z.object({ min: z.string(), mid: z.string(), full: z.string() });
const rule = z.object({ kind: z.enum(["weekdays", "every", "weekly", "flexible", "weeks", "months"]), days: weekdays, every: z.number().int().min(1).max(365), times: z.number().int().min(1).max(7), min: z.number().int().min(1).max(365), max: z.number().int().min(1).max(365), on: weekdays.optional(), gap: z.number().int().min(1).max(6).optional(), monthDay: z.number().int().min(1).max(31).optional() });
const reminder = z.object({ time, days: weekdays.nullable(), wait: z.boolean().optional() }).nullable();
const taskReminder = z.object({ day, time, wait: z.boolean().optional() }).nullish();
const part = z.enum(["morning", "afternoon", "evening"]).nullable();
export const SCHEMAS = {
  tasks: z.looseObject({ ...stored, reminder: taskReminder, title: z.string().min(1), description: z.string(), category: z.enum(CATEGORIES), projectId: id.nullable(), tags: z.array(z.string()), notes: z.string(), priority: level.nullable(), prioritySource: z.enum(["user", "assistant"]).nullable(), deadline: day.nullable(), deadlineConfirmed: z.boolean(), appointment: z.boolean(), estimateMin: amount, estimateBy: z.enum(["user", "assistant"]).optional(), actualMin: amount.nullable(), energy, startDifficulty: level, status: z.enum(["inbox", "todo", "doing", "done", "archived"]), postponedUntil: instant.nullable(), microactions: z.array(step), dependsOn: z.array(z.object({ taskId: id, confirmed: z.boolean() })), repeat: repeat.nullable(), completedAt: instant.nullable() }),
  projects: z.looseObject({ ...stored, name: z.string().min(1), description: z.string(), category: z.enum(CATEGORIES).nullable(), shape: z.enum(SHAPES), tone: z.enum(TONES), startDate: day.nullable(), targetDate: day.nullable(), status: z.enum(["proposed", "active", "paused", "done", "archived"]), statusBefore: z.string().nullable(), notes: z.string(), completedAt: instant.nullable(), firstSteps: z.array(z.string()) }),
  blocks: z.looseObject({ ...stored, taskId: id.nullable(), habitId: id.nullish(), day, start: time.nullable(), minutes: amount, usual: z.object({ day, start: time.nullable(), minutes: amount }).nullish() }),
  notes: z.looseObject({ ...stored, kind: z.enum(["intention", "concern", "info"]), text: z.string(), firstStep: z.string().nullable() }),
  messages: z.looseObject({ ...stored, role: z.enum(["user", "assistant"]), text: z.string(), itemIds: z.array(z.string()), block: z.looseObject({ type: z.enum(["review", "confirm", "choice", "steps", "next"]), status: z.string() }).nullable(), queue: z.array(z.looseObject({ text: z.string() })), suggestions: z.array(z.looseObject({ label: z.string() })) }),
  events: z.looseObject({ ...stored, type: z.string(), taskId: z.string().nullable(), energy, minutes: amount.nullish(), category: z.enum(CATEGORIES).nullish(), stepId: id.optional(), projectId: id.nullish(), estimate: z.object({ minutes: amount, by: z.enum(["user", "assistant"]).nullable() }).optional() }),
  // Each preference is checked on its own when it is read: one that is wrong goes back to its default, and the rest stay.
  preferences: z.looseObject({ id, rev: z.string().catch(""), createdAt: z.string().catch(""), example: z.boolean().catch(false) }).transform((record) => cleanPreferences(record as object)),
  memories: z.looseObject({ ...stored, off: z.boolean().optional(), status: z.enum(["accepted", "dismissed"]) }),
  habits: z.looseObject({ ...stored, name: z.string().min(1), description: z.string(), notes: z.string(), category: z.enum(CATEGORIES), shape: z.enum(SHAPES), tone: z.enum(TONES), effort: energy, time: time.nullable(), startDay: day, plans: z.array(z.object({ from: day, rule, measure: measure.nullable() })).min(1), versions: versions.nullable(), pauses: z.array(z.object({ from: day, to: day.nullable() })), reminder, status: z.enum(["active", "archived"]) }),
  habitLogs: z.looseObject({ ...stored, habitId: id, day, state: z.enum(["done", "partial", "skipped"]), entries: z.array(z.object({ at: instant, amount: amount.nullable(), level: z.enum(["min", "mid", "full"]).nullable(), energy })), target: measure.nullable() }).refine((log) => log.id === `${log.habitId}@${log.day}`),
  routines: z.looseObject({ ...stored, name: z.string().min(1), part, time: time.nullable(), days: weekdays, habitIds: z.array(id), reminder, status: z.enum(["active", "paused", "archived"]) }),
  routineLogs: z.looseObject({ ...stored, routineId: id, day, habitIds: z.array(id), due: z.array(id), closed: z.boolean() }).refine((log) => log.id === `${log.routineId}@${log.day}`),
  rewards: z.looseObject({ ...stored, reason: z.enum(REWARD_REASONS), points: amount, sourceId: id.nullable(), day, amount: amount.nullable(), category: z.enum(CATEGORIES).nullish(), projectId: id.nullish() }),
  room: z.looseObject({ ...stored, items: z.partialRecord(z.enum(PLACES), z.string().max(40).nullable()), seen: z.array(z.string()) }),
  insights: z.looseObject({ ...stored, key: id, state: z.enum(["saved", "dismissed"]), title: z.string(), text: z.string(), facts: z.array(z.string()), from: day, to: day, value: z.union([z.string(), z.number()]) }),
  notices: z.looseObject({ ...stored, kind: z.enum(NOTICE_KINDS), of: z.enum(["task", "habit", "routine", "review", "pet"]), recordId: id.nullable(), text: z.string().max(400), day, time, read: z.boolean(), shown: z.boolean(), missed: z.boolean(), again: instant.nullable(), removed: z.boolean() }),
} satisfies Record<keyof Snapshot, z.ZodType>;

/** Null when the file is not a valid copy. It is all or nothing: a half copy would lose things without saying so. */
export function readCopy(text: string): Snapshot | null {
  try {
    const file = JSON.parse(text);
    if (file?.app !== APP || !READABLE.includes(file.version) || typeof file.data !== "object") return null;
    const snapshot = emptySnapshot();
    for (const name of COLLECTIONS) {
      const records = z.record(z.string(), SCHEMAS[name]).parse(file.data[name] ?? {});
      if (Object.entries(records).some(([key, record]) => key !== record.id)) return null;
      (snapshot as unknown as Record<string, unknown>)[name] = records;
    }
    // Relations are checked as in any other write.
    const { tasks, blocks, habitLogs, routines, routineLogs } = snapshot;
    const fixed = withRelations(snapshot, { tasks, blocks, habitLogs, routines, routineLogs });
    // What was earned was already settled when it happened.
    delete fixed.rewards;
    return overlay(snapshot, fixed);
  } catch { return null; }
}
