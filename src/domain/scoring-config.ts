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
  priority: { 1: 0, 2: 9, 3: 20 },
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
  /** Most a habit observed at this time of day can add. */
  preferenceMax: 6,
  preferenceMinEvents: 5,
} as const;
