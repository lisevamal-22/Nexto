import type { Understood } from "@/ai/contract";
import { nextMonday, permissionOf, problemWith } from "./actions";
import { addDays, dayOf, longDay } from "./dates";
import { capitalize, mentioned, sameTask } from "./text";
import type { Action, Block, DraftItem, Effect, Option, Snapshot, Task, TaskIntent, Tone } from "./types";

export interface Context {
  snapshot: Snapshot;
  tone: Tone;
  now: Date;
  /** Reference used with the model -> real id. */
  refs: ReadonlyMap<string, string>;
  source: "demo" | "ai";
  rescueOffered: boolean;
  newId(): string;
}
/** One reply: what is said, what is applied now and the single block that needs the user. */
export interface Turn {
  reply: string;
  actions: Action[];
  block: Block | null;
  queue: { text: string; block: Block }[];
  suggestions: Option[];
  taskId: string | null;
}

const choice = (options: Option[]): Block => ({ type: "choice", options, status: "open", chosen: null });
const option = (label: string, effect: Effect): Option => ({ label, effect });
export const nextBlock = (taskId: string | null = null): Block => ({ type: "next", taskId, status: "open" });
export const AFTER_PROGRESS = "¿Quieres continuar o prefieres dejarlo aquí?";
export const afterProgress = (): Block => choice([option("Continuar", { do: "next" }), option("Dejarlo aquí", { do: "reply", text: "Perfecto. Lo que has hecho ya está apuntado." })]);
export const RESCUE: Option = option("Modo rescate", { do: "go", href: "/rescate" });

export function draftsFrom(understood: Understood, context: Context): DraftItem[] {
  const open = openTasks(context.snapshot);
  const ids = understood.new_items.map(() => context.newId());
  return understood.new_items.map((item, index) => {
    const matches = item.type === "task" ? open.map((task) => ({ task, same: sameTask(item.title, task.title) })) : [];
    const twin = matches.find((match) => match.same === "yes") ?? matches.find((match) => match.same === "maybe");
    return {
      id: ids[index]!, type: item.type, title: capitalize(item.title), category: item.category, priority: item.priority as DraftItem["priority"],
      deadline: item.deadline, dateGuessed: !!item.deadline && !item.deadline_explicit, time: item.time, estimateMin: item.estimate_min, energy: item.energy,
      startDifficulty: item.start_difficulty as DraftItem["startDifficulty"], firstStep: item.first_step ? { title: item.first_step, minutes: item.first_step_min } : null,
      projectId: null, projectSteps: item.project_steps, dependsOn: item.depends_on === null ? null : ids[item.depends_on] ?? null, dependencyConfirmed: false,
      sameAs: twin?.task.id ?? null, useExisting: twin?.same === "yes", applyDate: false,
    };
  });
}
const openTasks = (snapshot: Snapshot) => Object.values(snapshot.tasks).filter((task) => task.status === "open");
const isDoubtful = (draft: DraftItem) => draft.dateGuessed || !!draft.dependsOn || !!draft.sameAs;

/** A request about one known task, once it is clear which one. */
export function resolveIntent(intent: TaskIntent, taskId: string, extra: { date: string | null; otherId?: string | null }, context: Context): { text: string; action: Action | null; block: Block | null } {
  const task = context.snapshot.tasks[taskId];
  if (!task) return { text: "Esa tarea ya no existe.", action: null, block: null };
  const name = `«${task.title}»`;
  const warm = context.tone !== "direct";
  const today = dayOf(context.now);
  const unstick = () => choice([option("Hazlo más pequeño", { do: "smaller", taskId }), option("Dividirla en pasos", { do: "decompose", taskId }), option("Ahora no", { do: "act", action: { type: "postpone", taskId, date: addDays(today, 1) }, reply: "Hecho. Por hoy, fuera de la vista." })]);
  /** Runs the action or turns it into a question, whatever the permission says. */
  const propose = (action: Action, direct: string, question: string, block: Block | null = null) => {
    const problem = problemWith(action, context.snapshot, context.now);
    if (problem) return { text: problem, action: null, block: null };
    if (permissionOf(action, context.snapshot) === "direct") return { text: direct, action, block };
    return { text: question, action: null, block: { type: "confirm", action, rev: task.rev, status: "open" } as Block };
  };
  switch (intent) {
    case "complete": return propose({ type: "complete", taskId }, `¡Bien! ${name} está terminada. ${AFTER_PROGRESS}`, "", afterProgress());
    case "progress": return propose({ type: "progress", taskId }, `Eso cuenta: queda apuntado en ${name}. ${AFTER_PROGRESS}`, "", afterProgress());
    case "still_open": return { text: `${warm ? `Sin prisa, ${name} sigue ahí.` : `${name} sigue pendiente.`} ¿Qué te ayudaría ahora?`, action: null, block: unstick() };
    case "obstacle": return { text: `${warm ? "Pasa a menudo, y no dice nada malo de ti. " : ""}Vamos a hacer que ${name} cueste menos.`, action: null, block: unstick() };
    case "change_date": {
      if (!extra.date) {
        const to = (date: string): Effect => ({ do: "intent", intent: "change_date", taskId, date });
        return { text: `¿Para cuándo dejamos ${name}?`, action: null, block: choice([option("Mañana", to(addDays(today, 1))), option("La semana que viene", to(nextMonday(today))), option("Dejarla como está", { do: "reply", text: "Vale, no toco nada." })]) };
      }
      const dated = !!(task.deadline || task.time);
      const action: Action = dated ? { type: "deadline", taskId, date: extra.date } : { type: "postpone", taskId, date: extra.date };
      return propose(action, `Hecho: ${name} vuelve el ${longDay(extra.date)}.`, `${name} tiene fecha. ¿La cambio?`);
    }
    case "remove_date": return task.deadline ? propose({ type: "deadline", taskId, date: null }, "", `¿Le quito la fecha a ${name}?`) : { text: `${name} no tenía fecha.`, action: null, block: null };
    case "archive": return propose({ type: "archive", taskId }, "", `¿Archivo ${name}?`);
    case "decompose": return { text: "", action: null, block: null };
    case "merge": case "depend": {
      if (!extra.otherId || !context.snapshot.tasks[extra.otherId]) return { text: "No tengo claro qué dos tareas son.", action: null, block: null };
      const other = context.snapshot.tasks[extra.otherId]!.title;
      return intent === "merge" ? propose({ type: "merge", taskId, duplicateId: extra.otherId }, "", `${name} y «${other}» parecen la misma. ¿Las uno?`)
        : propose({ type: "depend", taskId, onId: extra.otherId }, "", `¿${name} tiene que esperar a «${other}»?`);
    }
  }
}

export interface TurnResult extends Turn {
  /** Tasks the user asked to split. Splitting may need the AI, so the caller does it. */
  decompose: string[];
}

export function converse(understood: Understood, context: Context): TurnResult {
  const { snapshot, tone, now } = context;
  const today = dayOf(now);
  const demo = context.source === "demo";
  const overwhelmed = understood.emotion === "overwhelmed" || understood.emotion === "stuck";
  const warm = tone === "supportive" || (tone === "adaptive" && overwhelmed);
  const actions: Action[] = [], decompose: string[] = [];
  const pending: { text: string; block: Block }[] = [];
  const said: string[] = [];
  const undone: string[] = [];
  const suggestions: Option[] = [];
  let taskId: string | null = null;
  let progress = false;

  if (understood.tone_request && understood.tone_request !== tone) {
    const mode = { direct: "directo", supportive: "cercano", adaptive: "adaptativo" }[understood.tone_request];
    pending.push({ text: `Vale, tono ${mode} a partir de ahora. ¿Lo dejo así siempre?`, block: choice([option("Sí, siempre", { do: "tone", tone: understood.tone_request }), option("Solo por ahora", { do: "reply", text: "Hecho." })]) });
  }

  for (const item of understood.task_actions) {
    const ids = item.refs.map((ref) => context.refs.get(ref)).filter((id): id is string => !!id && snapshot.tasks[id]?.status === "open");
    const pair = item.intent === "merge" || item.intent === "depend";
    if (ids.length === 0) { pending.push(unknownTask(item.intent, item.said, context)); continue; }
    if (ids.length > 1 && !pair) {
      pending.push({ text: "¿A cuál te refieres?", block: choice(ids.slice(0, 4).map((id) => option(snapshot.tasks[id]!.title, { do: "intent", intent: item.intent, taskId: id, date: item.date }))) });
      continue;
    }
    taskId = ids[0]!;
    if (item.intent === "decompose") { decompose.push(taskId); continue; }
    const result = resolveIntent(item.intent, taskId, { date: item.date, otherId: ids[1] }, context);
    if (result.action) {
      actions.push(result.action);
      if (item.intent === "complete" || item.intent === "progress") { progress = true; said.push(result.text.replace(` ${AFTER_PROGRESS}`, "")); } else said.push(result.text);
    } else if (result.block) pending.push({ text: result.text, block: result.block });
    else undone.push(result.text);
  }

  const drafts = draftsFrom(understood, context);
  const already = drafts.filter((draft) => draft.sameAs && draft.useExisting);
  const fresh = drafts.filter((draft) => !already.includes(draft));
  const tasks = drafts.filter((draft) => draft.type === "task");
  const review = drafts.length >= 3 || fresh.some(isDoubtful) || already.some((draft) => draft.deadline && draft.deadline !== snapshot.tasks[draft.sameAs!]!.deadline);
  let saved = false;
  if (review) {
    pending.unshift({ text: `${warm ? "Vamos a quitarle un poco de peso a todo esto. " : ""}${found(drafts.length)}${warm ? " Guárdalo y te propongo una sola cosa pequeña." : ""}`, block: { type: "review", items: drafts, status: "open" } });
  } else {
    if (fresh.length) { actions.push({ type: "create", drafts: fresh, reviewed: false }); saved = true; said.push(savedText(fresh, warm)); }
    for (const draft of already) { taskId = draft.sameAs; said.push(`«${snapshot.tasks[draft.sameAs!]!.title}» ya la tenía apuntada, así que no la repito.`); }
    if (understood.local?.reminder && tasks.length) said.push("Todavía no puedo avisarte, pero la verás en Inicio.");
  }

  if (understood.best_time) pending.push({ text: "Bueno saberlo. ¿Lo tengo en cuenta siempre?", block: { type: "confirm", action: { type: "remember", key: "daypart", value: understood.best_time }, rev: "", status: "open" } });
  if (understood.hypothetical) {
    const idea: DraftItem = { ...blankDraft(context.newId()), type: "intention", title: understood.hypothetical };
    pending.push({ text: "Suena a idea, no a tarea, así que no la he guardado. ¿Quieres que la conserve?", block: choice([option("Guardar como intención", { do: "act", action: { type: "create", drafts: [idea], reviewed: true }, reply: "Guardada, sin compromiso." }), option("Solo pensaba en alto", { do: "reply", text: "Perfecto, se queda en eso." })]) });
  }

  const question = understood.local?.question;
  if (question === "today") said.push(todayText(snapshot, today));
  if (question === "memory") { said.push("Todo lo que recuerdo de ti está en Ajustes. Ahí puedes cambiarlo o borrarlo."); suggestions.push(option("Ver lo que recuerdas", { do: "go", href: "/ajustes#memoria" })); }
  if (question === "unknown" && !pending.length && !said.length) { said.push("En modo demo no sé responder a eso. Puedo ordenar lo que me cuentes o proponerte por dónde empezar."); suggestions.push(option("¿Por dónde empiezo?", { do: "next" })); }

  const wantsNext = understood.wants_next || !!understood.energy_request || overwhelmed || already.length > 0;
  if (progress && !pending.length) pending.push({ text: AFTER_PROGRESS, block: afterProgress() });
  else if (wantsNext && !decompose.length && !pending.some(({ block }) => block.type !== "review" && block.type !== "confirm")) {
    const lead = understood.energy_request === "low" ? "Con poca energía, algo muy pequeño." : warm && !review ? "No hace falta resolverlo entero ahora. Solo esto:" : understood.emotion === "ready" ? "Vamos." : "Yo empezaría por aquí.";
    // After a review the next step appears once the list is saved.
    if (!review) pending.push({ text: lead, block: nextBlock(understood.wants_next || overwhelmed || understood.energy_request ? null : taskId) });
  }
  if (overwhelmed && !context.rescueOffered) suggestions.push(RESCUE);
  if (saved && !pending.length) suggestions.push(option("¿Por dónde empiezo?", { do: "next" }));
  if (!said.length && !pending.length && !decompose.length && !undone.length) {
    said.push(demo ? "No lo he entendido del todo. Puedes contármelo de otra forma o elegir algo de aquí." : "");
    if (demo) suggestions.push(option("¿Por dónde empiezo?", { do: "next" }), RESCUE);
  }

  const [first, ...queue] = pending;
  const local = [...said, first?.text ?? ""].filter(Boolean);
  // With AI the model writes the reply, but a question about a specific change is always ours.
  const ours = first && (first.block.type === "confirm" || first.block.type === "choice") ? first.text : "";
  // A model may claim a change is done or already confirmed: next to a confirmation, its words are left out.
  const text = demo || !understood.reply || first?.block.type === "confirm" ? local.join(" ") : [understood.reply, ours && !understood.reply.includes("?") ? ours : ""].filter(Boolean).join(" ");
  return { reply: [text, ...undone].filter(Boolean).join(" "), actions, block: first?.block ?? null, queue, suggestions: suggestions.slice(0, 3), taskId, decompose };
}

function unknownTask(intent: TaskIntent, said: string, context: Context): { text: string; block: Block } {
  const draft: DraftItem = { ...blankDraft(context.newId()), title: capitalize(said || "Algo que has hecho") };
  if (intent === "complete" || intent === "progress") {
    return { text: `No lo tenía apuntado, pero cuenta igual. ¿Lo guardo como hecho?`, block: choice([option("Guardar como hecho", { do: "act", action: { type: "create", drafts: [draft], reviewed: true, done: true }, reply: "Apuntado. Bien hecho." }), option("No hace falta", { do: "reply", text: "Vale, me quedo con la buena noticia." })]) };
  }
  if (!said) return { text: "No sé a qué tarea te refieres. ¿Quieres que te proponga algo?", block: choice([option("Proponme algo", { do: "next" }), option("Ahora no", { do: "reply", text: "Vale. Aquí estoy." })]) };
  return { text: `No encuentro «${draft.title}» entre tus tareas. ¿La apunto?`, block: choice([option("Apuntarla", { do: "act", action: { type: "create", drafts: [draft], reviewed: true }, reply: "Apuntada.", next: false }), option("No hace falta", { do: "reply", text: "Vale, lo dejo como está." })]) };
}
export function blankDraft(id: string): DraftItem {
  return { id, type: "task", title: "", category: "Personal", priority: 2, deadline: null, dateGuessed: false, time: null, estimateMin: 20, energy: "medium", startDifficulty: 2, firstStep: null, projectId: null, projectSteps: [], dependsOn: null, dependencyConfirmed: false, sameAs: null, useExisting: false, applyDate: false };
}

const NUMBERS = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];
const found = (count: number) => `He encontrado ${NUMBERS[count] ?? count} ${count === 1 ? "cosa" : "cosas"} que podemos organizar.`;
function savedText(drafts: DraftItem[], warm: boolean): string {
  const count = (type: DraftItem["type"]) => drafts.filter((draft) => draft.type === type).length;
  const parts: string[] = [];
  if (count("concern")) parts.push(warm || count("concern") === drafts.length ? "Normal que eso pese. Lo dejo anotado, sin convertirlo en tarea." : "La preocupación queda anotada, no como tarea.");
  const tasks = count("task");
  if (tasks) parts.push(tasks === 1 ? `Guardada, con un primer paso corto.` : `Guardadas las ${NUMBERS[tasks]}, cada una con un primer paso corto.`);
  else if (count("project")) parts.push("Esto tiene tamaño de proyecto: te propongo por dónde empezar.");
  else if (!count("concern")) parts.push("Guardado, sin compromiso.");
  return parts.join(" ");
}
function todayText(snapshot: Snapshot, today: string): string {
  const due = openTasks(snapshot).filter((task) => task.deadline === today && task.deadlineConfirmed);
  const appointments = due.filter((task) => task.time).sort((a, b) => a.time!.localeCompare(b.time!));
  const list = [...appointments.map((task) => `${task.title} a las ${task.time}`), ...due.filter((task) => !task.time).map((task) => task.title)];
  return list.length ? `Para hoy tienes: ${new Intl.ListFormat("es-ES").format(list)}.` : "Hoy no tienes nada con fecha.";
}

const ASKS_ABOUT_TODAY = /\bhoy\b|\bagenda\b|\bcitas?\b|por d[oó]nde (empiezo|empezar)|qu[eé] (hago|me toca|toca)/i;
/** Only what the message may need: tasks it seems to mention, the current one and, if it asks about today, today's. */
export function relatedTasks(text: string, snapshot: Snapshot, focusId: string | null, now: Date, limit = 10): Task[] {
  const open = openTasks(snapshot);
  const pieces = text.split(/[\n.,;!?]| y /).filter((piece) => piece.trim());
  const picked = new Set<Task>();
  if (focusId && snapshot.tasks[focusId]?.status === "open") picked.add(snapshot.tasks[focusId]);
  for (const piece of pieces) for (const task of mentioned(piece, open)) picked.add(task);
  if (ASKS_ABOUT_TODAY.test(text)) for (const task of open) if (task.deadline === dayOf(now)) picked.add(task);
  return [...picked].slice(0, limit);
}

/** Whether to offer a gentle return instead of the usual Home. */
export function isReturning(lastActiveDay: string | null, today: string): boolean {
  return !!lastActiveDay && addDays(lastActiveDay, 3) <= today;
}
