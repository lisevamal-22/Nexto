import * as z from "@/domain/zod";
import { DEFAULT_ZONE, isDay, isTime, isZone, weekday } from "./dates";
import { HOME_MODULES, type Preferences, type Snapshot } from "./types";

/**
 * Every preference, its default and what it accepts, in one place. A value that makes no sense (an old copy, a newer
 * version, something damaged) goes back to its default without dragging the others along.
 */
export const PREFERENCES = "me";
const time = z.string().refine(isTime), instant = z.string().refine((value) => !Number.isNaN(Date.parse(value)));
const days = z.array(z.number().int().min(0).max(6)).transform((list) => [...new Set(list)].sort());
const part = z.enum(["morning", "afternoon", "evening"]);
const yes = z.boolean();
const SHAPE = {
  id: z.string(), rev: z.string(), createdAt: z.string(), example: yes,
  tone: z.enum(["adaptive", "supportive", "direct"]), energy: z.enum(["low", "medium", "high"]), seeded: yes, lastActiveDay: z.string().refine(isDay).nullable(), detectPatterns: yes, dayStart: time, dayEnd: time, habitsInCalendar: yes,
  reminders: yes, systemNotices: yes, noticeNames: yes, pastCounted: yes, points: yes, celebrations: yes, sound: yes, motion: z.enum(["all", "soft", "none"]), petHome: yes, petDone: yes, petReturn: yes, period: z.string().max(60).nullable(), aiComments: yes,
  name: z.string().max(40), picture: z.enum(["initial", "axolotl", "photo"]), photo: z.string().max(200_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).nullable(),
  zones: z.array(z.object({ zone: z.string().refine(isZone), since: instant })).max(200), zoneRefused: z.string().max(60).nullable(), hour12: yes, shortDates: yes, weekFromSunday: yes, openAt: z.enum(["/", "/tareas", "/calendario", "/habitos"]),
  workDays: days, dayHours: z.record(z.string().regex(/^[0-6]$/), z.object({ start: time, end: time }).refine(({ start, end }) => start < end)), workStart: time.nullable(), workEnd: time.nullable(), buffer: z.number().int().min(0).max(60), dayLoad: z.number().int().min(30).max(960).nullable(),
  defaultMinutes: z.number().int().min(5).max(240), planWith: z.enum(["days", "hours"]), smallSteps: yes, taskView: z.enum(["hoy", "proximas", "bandeja", "proyectos", "todas"]), taskSort: z.enum(["smart", "date", "recent"]), taskGroup: z.enum(["none", "project", "category"]), stepsOpen: yes, searchArchived: yes,
  calendarView: z.enum(["auto", "dia", "semana", "mes"]), habitView: z.enum(["hoy", "todos", "rutinas", "ritmo"]), energyWeight: z.enum(["much", "normal", "none"]), lightParts: z.array(part).transform((list) => [...new Set(list)]),
  othersInView: yes, showMinutes: yes, useDeadlines: yes, useProject: yes, suggestHabits: yes, askFirst: z.array(z.string().max(40)).max(40), keptPrivate: z.array(z.string().max(100)).max(5000),
  noticeLevel: z.enum(["all", "important", "choose"]), noticeMine: yes, noticeAppointments: yes, appointmentLead: z.union([z.literal(5), z.literal(15), z.literal(30), z.literal(60)]), noticeDeadlines: yes, noticePlans: yes, noticeAwards: yes, noticeMax: z.number().int().min(1).max(50).nullable(),
  quiet: yes, quietStart: time, quietEnd: time, quietAfter: z.enum(["together", "drop"]), silence: z.object({ from: instant, until: instant.nullable() }).nullable(), dailyReview: yes, dailyAt: time, weeklyReview: yes, weeklyDay: z.number().int().min(0).max(6), weeklyAt: time,
  weekFocus: z.object({ monday: z.string().refine(isDay), taskIds: z.array(z.string()).max(3) }).nullable(),
  theme: z.enum(["light", "dark", "system"]), accent: z.preprocess((value) => (value === "cream" ? "blue" : value), z.enum(["blue", "sage", "neutral"])), textSize: z.enum(["normal", "large", "larger"]), compact: yes, contrast: yes, calm: yes, home: z.array(z.enum(HOME_MODULES)).transform((list) => [...new Set(list)]),
  setup: z.enum(["open", "done"]), noticesTold: yes, offers: z.array(z.string().max(20)).max(20), lastOffer: z.string().refine(isDay).nullable(), lastCopy: instant.nullable(),
} satisfies Record<keyof Preferences, z.ZodType>;

export const DEFAULT_PREFERENCES: Preferences = {
  id: PREFERENCES, rev: "", createdAt: "", example: false, tone: "adaptive", energy: "medium", seeded: false, lastActiveDay: null, detectPatterns: true, dayStart: "09:00", dayEnd: "21:00", habitsInCalendar: true,
  reminders: true, systemNotices: false, noticeNames: false, pastCounted: false, points: true, celebrations: true, sound: false, motion: "all", petHome: true, petDone: true, petReturn: true, period: null, aiComments: false,
  name: "", picture: "axolotl", photo: null, zones: [], zoneRefused: null, hour12: false, shortDates: false, weekFromSunday: false, openAt: "/",
  workDays: [1, 2, 3, 4, 5], dayHours: {}, workStart: null, workEnd: null, buffer: 0, dayLoad: null, defaultMinutes: 20, planWith: "days", smallSteps: false, taskView: "hoy", taskSort: "recent", taskGroup: "none", stepsOpen: true, searchArchived: false, calendarView: "auto", habitView: "hoy", energyWeight: "normal", lightParts: [],
  othersInView: false, showMinutes: true, useDeadlines: true, useProject: false, suggestHabits: true, askFirst: [], keptPrivate: [],
  noticeLevel: "choose", noticeMine: true, noticeAppointments: true, appointmentLead: 15, noticeDeadlines: true, noticePlans: false, noticeAwards: true, noticeMax: 6, quiet: true, quietStart: "22:00", quietEnd: "08:00", quietAfter: "together", silence: null,
  dailyReview: false, dailyAt: "20:00", weeklyReview: false, weeklyDay: 0, weeklyAt: "18:00", weekFocus: null,
  theme: "light", accent: "blue", textSize: "normal", compact: false, contrast: false, calm: false, home: ["today", "advances"],
  // Whoever already used the app has no need for the first steps.
  setup: "done", noticesTold: false, offers: [], lastOffer: null, lastCopy: null,
};

/** The stored record with its gaps and its nonsense filled in. */
export function cleanPreferences(stored: Partial<Preferences>): Preferences {
  const full: Record<string, unknown> = { ...DEFAULT_PREFERENCES };
  for (const [key, schema] of Object.entries(SHAPE)) {
    const value = (stored as Record<string, unknown>)[key];
    if (value === undefined) continue;
    const read = schema.safeParse(value);
    if (read.success) full[key] = read.data;
  }
  const clean = full as unknown as Preferences;
  // Pairs that only make sense together.
  if (clean.dayStart >= clean.dayEnd) Object.assign(clean, { dayStart: DEFAULT_PREFERENCES.dayStart, dayEnd: DEFAULT_PREFERENCES.dayEnd });
  if (!clean.workStart || !clean.workEnd || clean.workStart >= clean.workEnd) Object.assign(clean, { workStart: null, workEnd: null });
  if (clean.quietStart === clean.quietEnd) clean.quiet = false;
  if (clean.picture === "photo" && !clean.photo) clean.picture = "axolotl";
  return clean;
}

const cache = new WeakMap<object, Preferences>();
/** The only way to read them. */
export function preferencesOf(snapshot: Pick<Snapshot, "preferences">): Preferences {
  const stored = snapshot.preferences[PREFERENCES];
  if (!stored) return DEFAULT_PREFERENCES;
  let full = cache.get(stored);
  if (!full) cache.set(stored, full = cleanPreferences(stored));
  return full;
}

// --- What they mean ------------------------------------------------------------

export const zoneOf = (preferences: Preferences) => preferences.zones.at(-1)?.zone ?? DEFAULT_ZONE;
export const isWorkDay = (preferences: Preferences, day: string) => preferences.workDays.includes(weekday(day));
export const hoursOn = (preferences: Preferences, day: string) => preferences.dayHours[String(weekday(day))] ?? { start: preferences.dayStart, end: preferences.dayEnd };
/** First working day from `day` on, or the same day when there are none. */
export function workDayFrom(preferences: Preferences, day: string, add: (day: string, amount: number) => string): string {
  for (let ahead = 0; ahead < 7; ahead++) if (isWorkDay(preferences, add(day, ahead))) return add(day, ahead);
  return day;
}
