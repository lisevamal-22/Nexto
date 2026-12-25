import type { Energy } from "./types";

/** All the weights behind "Siguiente paso". First guess, meant to be tuned with real use. */
export const SCORING = {
  /** Points by days left until a confirmed deadline. Past dates count the same as today. */
  deadline: [
    { withinDays: 0, points: 40 },
    { withinDays: 1, points: 32 },
    { withinDays: 3, points: 22 },
    { withinDays: 7, points: 10 },
  ],
  priority: { none: 9, 1: 0, 2: 12, 3: 20 },
  /** Planned for right now, or for some moment today. */
  plan: { now: 34, today: 16 },
  /** The step does not fit before the next appointment, or fits in the short time left. */
  gap: { tooLong: -30, fits: 6, shortMinutes: 45 },
  /** energyFit[declared][required] */
  energyFit: {
    low: { low: 26, medium: 0, high: -30 },
    medium: { low: 8, medium: 14, high: 0 },
    high: { low: 0, medium: 8, high: 18 },
  } satisfies Record<Energy, Record<Energy, number>>,
  /** Short first steps matter more when energy is low. */
  shortStep: { low: 18, medium: 9, high: 3 },
  shortStepMinutes: 15,
  /** Subtracted per level of starting difficulty above the easiest. */
  startDifficulty: { low: 12, medium: 5, high: 1 },
  /** Already started: resuming is easier than starting. */
  inProgress: 8,
  /** Continuing with what was just touched. */
  justWorkedOn: 6,
  /** Weight of what the user says is in the way. Stronger than anything but a close deadline. */
  obstacle: 30,
  /** Suggestions turned down in a row before asking what is in the way. */
  rejectionsBeforeAsking: 3,
  /** Habits compete with tasks on the same scale, but never ahead of a task whose date is this close. */
  habit: { base: 9, routineMoment: 16, preferredTime: 10, smallVersion: 10, urgentDays: 3 },
  /** Work on a day off, or outside the hours the user set for it. A close deadline still counts for more. */
  work: { dayOff: -26, outside: -12, inside: 8, otherInside: -6, urgentDays: 1 },
  /** How much energy weighs, by what the user chose. */
  energyWeight: { much: 1.6, normal: 1, none: 0 },
  /** Another task of the project just worked on, when the user likes to follow one thread. */
  sameProject: 7,
  /** Chosen in the weekly review. */
  focus: 14,
  /** Most a habit observed at this time of day can add. */
  preferenceMax: 6,
  preferenceMinEvents: 5,
} as const;
