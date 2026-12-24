/**
 * How the axolotl looks. It is decided here and nowhere else, only from what has just happened and the time on the clock.
 * It cannot know how long someone was away, what is pending, or how much was done: there is no way to pass it in.
 */
export const MOODS = ["calm", "happy", "curious", "playful", "asleep", "celebrating", "with_you", "focused"] as const;
export type Mood = (typeof MOODS)[number];
export type Moment =
  | "nothing" | "greeted" | "step" | "habit" | "playing" | "writing" | "empty" | "starting"
  | "partial" | "skipped" | "rescue" | "returned"
  | "task" | "routine" | "project" | "level" | "achievement";

const MOOD_OF: Record<Moment, Mood> = {
  nothing: "calm", greeted: "happy", step: "happy", habit: "happy", playing: "playful", writing: "curious", empty: "curious", starting: "focused",
  partial: "with_you", skipped: "with_you", rescue: "with_you", returned: "with_you",
  task: "celebrating", routine: "celebrating", project: "celebrating", level: "celebrating", achievement: "celebrating",
};
const RESTFUL = new Set<Moment>(["nothing", "playing", "empty"]);
export const isNight = (hour: number) => hour >= 23 || hour < 7;
export const moodOf = (moment: Moment, hour: number): Mood => (RESTFUL.has(moment) && isNight(hour) ? "asleep" : MOOD_OF[moment]);

export const MOOD_TEXT: Record<Mood, string> = { calm: "Tranquilo", happy: "Contento", curious: "Curioso", playful: "Juguetón", asleep: "Dormido", celebrating: "Celebrando", with_you: "Acompañando", focused: "Concentrado" };
