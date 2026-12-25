/**
 * How the axolotl looks. It is decided here and nowhere else, only from what has just happened and the time on the clock.
 * It cannot know how long someone was away, what is pending, or how much was done: there is no way to pass it in.
 */
export const MOODS = ["calm", "happy", "excited", "curious", "asleep", "surprised", "with_you", "celebrating", "playful", "focused"] as const;
export type Mood = (typeof MOODS)[number];
export type Moment =
  | "nothing" | "greeted" | "touched" | "step" | "habit" | "playing" | "writing" | "empty" | "starting"
  | "partial" | "skipped" | "rescue" | "returned"
  | "task" | "routine" | "project" | "level" | "achievement";

const MOOD_OF: Record<Moment, Mood> = {
  nothing: "calm", greeted: "happy", touched: "surprised", step: "happy", habit: "happy", playing: "playful", writing: "curious", empty: "curious", starting: "focused",
  partial: "with_you", skipped: "with_you", rescue: "with_you", returned: "with_you",
  task: "celebrating", routine: "celebrating", project: "celebrating", level: "excited", achievement: "celebrating",
};
const RESTFUL = new Set<Moment>(["nothing", "playing", "empty"]);
export const isNight = (hour: number) => hour >= 23 || hour < 7;
export const moodOf = (moment: Moment, hour: number): Mood => (RESTFUL.has(moment) && isNight(hour) ? "asleep" : MOOD_OF[moment]);

export const MOOD_TEXT: Record<Mood, string> = { calm: "Tranquilo", happy: "Contento", excited: "Ilusionado", curious: "Curioso", asleep: "Dormido", surprised: "Sorprendido", with_you: "Acompañando", celebrating: "Celebrando", playful: "Juguetón", focused: "Concentrado" };
