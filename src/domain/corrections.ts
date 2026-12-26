import { plain } from "./text";
import { CATEGORIES, type Category, type DraftItem, type Guess, type Message, type Snapshot } from "./types";

/** What was understood, before anybody touches it. Kept with the reply, so it goes away when the conversation is deleted. */
export const guessesOf = (drafts: DraftItem[]): Record<string, Guess> => Object.fromEntries(drafts.filter((draft) => !draft.useExisting).map(({ id, type, category, deadline }) => [id, { type, category, deadline }]));

export type Corrected = "type" | "category" | "date" | "removed";
export interface Corrections { understood: number; changed: number; by: Record<Corrected, number> }

const listOf = (message: Message) => (message.block?.type === "review" ? message.block : null);
/** Compares what was understood with how it was left. Calculated each time, never stored. A list that was not saved says nothing about what was understood. */
export function correctionsIn(snapshot: Pick<Snapshot, "messages" | "tasks" | "projects" | "notes">, since = ""): Corrections {
  const found: Corrections = { understood: 0, changed: 0, by: { type: 0, category: 0, date: 0, removed: 0 } };
  for (const message of Object.values(snapshot.messages)) {
    if (!message.guesses || message.example || message.createdAt < since) continue;
    const list = listOf(message);
    if (list && list.status !== "done") continue;
    for (const [id, guess] of Object.entries(message.guesses)) {
      const draft = list?.items.find((item) => item.id === id), task = snapshot.tasks[id], type = task ? "task" : snapshot.projects[id] ? "project" : snapshot.notes[id]?.kind;
      // Saved and deleted later is not a correction: only what was taken out of the list before saving it.
      if (!type && (!list || draft)) continue;
      const wrong: Corrected[] = !type ? ["removed"] : type !== guess.type ? ["type"] : [...(task && task.category !== guess.category ? ["category" as const] : []), ...(draft && draft.deadline !== guess.deadline ? ["date" as const] : [])];
      found.understood++;
      if (wrong.length) found.changed++;
      for (const what of wrong) found.by[what]++;
    }
  }
  return found;
}

const LITTLE = new Set("para como cosa cosas algo esta este estos estas todo todos toda todas desde hasta sobre entre donde cuando antes despues manana tarde noche semana lunes martes miercoles jueves viernes sabado domingo nuevo nueva hacer llamar comprar mirar buscar pedir enviar".split(" "));
/** The words that say what a task is about. The first one is what is done with it, not what it is about. */
export const topicsOf = (title: string) => [...new Set(plain(title).split(/[^a-z0-9ñ]+/).filter((word, index) => word.length >= 4 && !LITTLE.has(word) && !(index === 0 && /(ar|er|ir)$/.test(word))))];

/** How many times the area has to be changed in the same way before asking if it is always so. */
export const TIMES = 3;
/** Words whose area the user always changes to the same one. It only asks: nothing here changes how things are understood. */
export function categoryHabits(snapshot: Pick<Snapshot, "messages" | "tasks">): { word: string; category: Category; times: number }[] {
  const seen = new Map<string, { moved: Map<Category, number>; kept: number }>();
  for (const message of Object.values(snapshot.messages)) for (const [id, guess] of Object.entries((!message.example && message.guesses) || {})) {
    const task = snapshot.tasks[id];
    if (!task) continue;
    for (const word of topicsOf(task.title)) {
      const entry = seen.get(word) ?? { moved: new Map<Category, number>(), kept: 0 };
      if (task.category === guess.category) entry.kept++; else entry.moved.set(task.category, (entry.moved.get(task.category) ?? 0) + 1);
      seen.set(word, entry);
    }
  }
  return [...seen].flatMap(([word, { moved, kept }]) => { const [first, ...more] = moved; return first && !more.length && !kept && first[1] >= TIMES ? [{ word, category: first[0], times: first[1] }] : []; })
    .sort((a, b) => b.times - a.times || a.word.localeCompare(b.word)).slice(0, 3);
}
/** The area the user has said a word belongs to. Without one, what was guessed. */
export function areaFor(title: string, guess: Category, memories: Snapshot["memories"]): Category {
  for (const word of topicsOf(title)) { const memory = memories[`category:${word}`]; if (memory?.status === "accepted" && !memory.off && CATEGORIES.some((name) => name === memory.value)) return memory.value as Category; }
  return guess;
}
