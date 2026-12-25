import type { Understood } from "@/ai/contract";
import { answer, isAnalysis } from "./analytics/answers";
import { ACHIEVEMENTS, achievementsOf } from "./achievements";
import { dayOf, mondayOf, relativeDay } from "./dates";
import { levelOf, LEVELS, REWARDS } from "./recognition";
import { achievementItem, howItArrives, isAvailable, ITEMS } from "./room";
import { lowerFirst, plain } from "./text";
import type { Option, Snapshot } from "./types";

type Question = NonNullable<Understood["asks_app"]>;
const list = new Intl.ListFormat("es-ES");
const words = (text: string) => plain(text).split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !/^(del|los|las|con|una)$/.test(word));
/** The thing in the room or the achievement that a phrase names, if it names one. */
export function appItem(phrase: string) {
  const said = new Set(words(phrase));
  const matches = (name: string) => { const own = words(name); return own.length > 0 && own.every((word) => said.has(word)); };
  const item = ITEMS.find(({ name }) => matches(name)) ?? ITEMS.find(({ name }) => said.has(words(name)[0]!) && said.size === 1);
  if (item) return { item, achievement: null };
  const achievement = ACHIEVEMENTS.find(({ name, surprise }) => !surprise && matches(name));
  return achievement ? { item: null, achievement } : null;
}

const go = (label: string, href: string): Option => ({ label, effect: { do: "go", href } });
const ROOM = go("Ver su cuarto", "/ajolote");
const count = (amount: number, one: string, many: string) => (amount ? [amount === 1 ? one : `${amount} ${many}`] : []);

/** Answers with what is really recorded. The assistant only recognises the question. */
export function aboutProgress(question: Question, phrase: string | null, snapshot: Snapshot, today: string, period: Understood["asks_period"] = null): { text: string; option: Option | null } {
  if (isAnalysis(question)) { const { text, label, href } = answer(question, period, snapshot, today); return { text, option: go(label, href) }; }
  const points = snapshot.preferences.me?.points ?? true;
  if (question === "week") return week(snapshot, today);
  const named = phrase ? appItem(phrase) : null;
  if (!points) return named?.item ? { text: `Ya tienes ${named.item.text}. Puedes ponerlo desde «Decorar».`, option: ROOM } : { text: "Tienes apagados los puntos, niveles y logros. Puedes volver a verlos en Configuración.", option: go("Abrir Ajustes", "/ajustes#ajolote") };
  const { level, name, points: total } = levelOf(snapshot.rewards);
  const how = `Llegan solos al hacer cosas: ${REWARDS.step} por un paso, ${REWARDS.task} por una tarea, ${REWARDS.habit} por un hábito. A medias también cuenta. No se pierden, y nadie puede ponerlos a mano, tampoco yo.`;
  switch (question) {
    case "points": return { text: `Llevas ${total.toLocaleString("es-ES")} ${total === 1 ? "punto" : "puntos"} y estás en el nivel ${level}, ${name}.`, option: ROOM };
    case "how": return { text: how, option: go("Ver cómo funciona", "/ajolote") };
    case "level": return { text: level === LEVELS.length ? "Ya estás en el último nivel. Todo lo que hagas sigue contando." : "Se sube haciendo lo de siempre, a tu ritmo. No hace falta elegir nada por los puntos.", option: null };
    case "achievements": {
      const got = achievementsOf(snapshot, today).filter((view) => view.day).sort((a, b) => b.day!.localeCompare(a.day!));
      return { text: got.length ? `Tienes ${got.length === 1 ? "un logro" : `${got.length} logros`}${got.length > 3 ? ". Los últimos" : ""}: ${list.format(got.slice(0, 3).map((view) => `«${view.item.name}»`))}.` : "Todavía no tienes ningún logro. Llegan solos al usar la app.", option: ROOM };
    }
    case "item": {
      if (!named) return { text: "No encuentro eso en su cuarto. En «Decorar» está todo, con cómo llega cada cosa.", option: ROOM };
      const { item, achievement } = named;
      if (item && isAvailable(item, snapshot.rewards, true)) return { text: `Ya tienes ${item.text}. Puedes ponerlo desde «Decorar».`, option: ROOM };
      const needed = achievement ?? ACHIEVEMENTS.find(({ id }) => "achievement" in item!.from && item!.from.achievement === id) ?? null;
      if (!needed) return { text: `Llega ${lowerFirst(howItArrives(item!))}. Ahora estás en el ${level}.`, option: ROOM };
      const view = achievementsOf(snapshot, today).find((one) => one.item.id === needed.id), gift = achievementItem(needed.id);
      if (view?.day) return { text: `Ya tienes «${needed.name}». Llegó ${relativeDay(view.day, today)}.`, option: ROOM };
      const advance = view?.advance && view.advance.total > 1 && view.advance.done ? ` Llevas ${view.advance.done} de ${view.advance.total}.` : "";
      return { text: `${item ? `Llega con el logro «${needed.name}»` : `«${needed.name}» llega así`}: ${lowerFirst(needed.text)}${advance}${!item && gift ? ` Trae ${gift.text}.` : ""}`, option: ROOM };
    }
  }
}

/** What was really done, with nothing about points, so it works with them off. */
function week(snapshot: Snapshot, today: string): { text: string; option: Option | null } {
  const from = mondayOf(today), within = (at: string | null | undefined) => !!at && dayOf(new Date(at)) >= from;
  const tasks = Object.values(snapshot.tasks).filter((task) => !task.example);
  const done = tasks.filter((task) => task.status === "done" && within(task.completedAt));
  const steps = tasks.filter((task) => !done.includes(task)).flatMap((task) => task.microactions.filter((step) => within(step.doneAt))).length;
  const logs = Object.values(snapshot.habitLogs).filter((log) => !log.example && log.day >= from && log.state !== "skipped");
  const habits = new Set(logs.map((log) => log.habitId)).size;
  const parts = [...count(done.length, "una tarea terminada", "tareas terminadas"), ...count(steps, "un paso en otra cosa", "pasos en otras cosas"), ...count(logs.length, "un hábito hecho", `veces con ${habits === 1 ? "un hábito" : `${habits} hábitos`}`)];
  if (!parts.length) return { text: "Esta semana aún no hay nada apuntado aquí, y no pasa nada. Si te apetece, busco algo pequeño.", option: { label: "Algo pequeño", effect: { do: "next" } } };
  const which = done.length ? ` ${done.length > 3 ? "Entre ellas, " : "Has terminado "}${list.format(done.slice(0, 3).map((task) => `«${task.title}»`))}.` : "";
  return { text: `Esta semana: ${list.format(parts)}.${which}`, option: null };
}
