import type { Understood } from "@/ai/contract";
import { nextMonday, permissionOf, problemWith, versionOf } from "./actions";
import { blocksOf, entriesBetween } from "./calendar";
import { addDays, dayOf, longDay, relativeDay } from "./dates";
import { isOpen } from "./progress";
import { aboutProgress } from "./converse-progress";
import { habitTurn } from "./converse-habits";
import { capitalize, mentioned, sameTask } from "./text";
import type { Action, Block, DraftItem, Effect, Level, Option, Project, Repeat, Snapshot, Task, TaskIntent, Tone } from "./types";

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
const confirm = (action: Action, snapshot: Snapshot): Block => ({ type: "confirm", action, rev: versionOf(action, snapshot), status: "open" });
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
      id: ids[index]!, type: item.type, title: capitalize(item.title), category: item.category, priority: item.priority === 2 ? null : item.priority as Level,
      deadline: item.deadline, dateKind: item.date_kind, unclear: item.unclear, dateGuessed: !!item.deadline && !item.deadline_explicit, time: item.time, estimateMin: item.estimate_min, energy: item.energy,
      startDifficulty: item.start_difficulty as DraftItem["startDifficulty"], firstStep: item.first_step ? { title: item.first_step, minutes: item.first_step_min } : null,
      projectId: (item.project && context.refs.get(item.project)) || null, projectSteps: item.project_steps, dependsOn: item.depends_on === null ? null : ids[item.depends_on] ?? null, dependencyConfirmed: false,
      sameAs: twin?.task.id ?? null, useExisting: twin?.same === "yes", applyDate: false,
    };
  });
}
const openTasks = (snapshot: Snapshot) => Object.values(snapshot.tasks).filter(isOpen);
const isDoubtful = (draft: DraftItem) => draft.dateGuessed || !!draft.dependsOn || !!draft.sameAs;

/** A request about one known task, once it is clear which one. */
export interface Extra { date: string | null; time?: string | null; otherId?: string | null; projectId?: string | null; repeat?: Repeat | null; value?: string | null }
export function resolveIntent(intent: TaskIntent, taskId: string, extra: Extra, context: Context): { text: string; action: Action | null; block: Block | null } {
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
    return { text: question, action: null, block: { type: "confirm", action, rev: versionOf(action, context.snapshot), status: "open" } as Block };
  };
  switch (intent) {
    case "complete": return propose({ type: "complete", taskId }, `¡Bien! ${name} está terminada. ${AFTER_PROGRESS}`, "", afterProgress());
    case "progress": return propose({ type: "progress", taskId }, `Eso cuenta: queda apuntado en ${name}. ${AFTER_PROGRESS}`, "", afterProgress());
    case "still_open": return { text: `${warm ? `Sin prisa, ${name} sigue ahí.` : `${name} sigue pendiente.`} ¿Qué te ayudaría ahora?`, action: null, block: unstick() };
    case "obstacle": return { text: `${warm ? "Pasa a menudo, y no dice nada malo de ti. " : ""}Vamos a hacer que ${name} cueste menos.`, action: null, block: unstick() };
    case "change_date": case "plan": {
      if (!extra.date) {
        const to = (date: string): Effect => ({ do: "intent", intent, taskId, date });
        return { text: intent === "plan" ? `¿Cuándo quieres ponerte con ${name}?` : `¿Para cuándo dejamos ${name}?`, action: null, block: choice([option("Mañana", to(addDays(today, 1))), option("La semana que viene", to(nextMonday(today))), option("Dejarla como está", { do: "reply", text: "Vale, no toco nada." })]) };
      }
      const planned = blocksOf(context.snapshot, taskId).some((block) => task.repeat || block.day >= today);
      const when = `el ${longDay(extra.date)}${extra.time ? ` a las ${extra.time}` : ""}`;
      const move: Action = { type: "plan", taskId, day: extra.date, start: extra.time ?? null, minutes: null };
      if (task.appointment) return propose(move, "", `${name} es una cita. ¿La muevo?`);
      if (intent === "plan" || extra.time || (planned && !task.deadline)) return propose(move, `Hecho: ${name}, ${when}.${task.deadline ? " La fecha límite no cambia." : ""}`, "");
      if (planned) return { text: `${name} tiene fecha límite y un rato reservado. ¿Qué muevo?`, action: null, block: choice([option("El rato reservado", { do: "act", action: move, reply: `Hecho, ${when}.` }), option("La fecha límite", { do: "act", action: { type: "deadline", taskId, date: extra.date }, reply: `La fecha límite pasa al ${longDay(extra.date)}.` })]) };
      return propose(task.deadline ? { type: "deadline", taskId, date: extra.date } : { type: "postpone", taskId, date: extra.date }, `Hecho: ${name} vuelve ${when}.`, `${name} tiene fecha. ¿La cambio?`);
    }
    case "remove_date": case "unplan": {
      const planned = blocksOf(context.snapshot, taskId).length > 0;
      if (planned && (intent === "unplan" || !task.deadline)) return propose({ type: "unplan", taskId }, `Hecho: ${name} ya no está en el calendario. La tarea sigue guardada.`, `${name} es una cita. ¿La quito del calendario?`);
      return task.deadline && intent === "remove_date" ? propose({ type: "deadline", taskId, date: null }, "", `¿Le quito la fecha a ${name}?`) : { text: `${name} no tenía fecha.`, action: null, block: null };
    }
    case "start": return propose({ type: "start", taskId }, `A por ${name}.`, "", nextBlock(taskId));
    case "assign": {
      const project = extra.projectId ? context.snapshot.projects[extra.projectId] : undefined;
      if (project) return task.projectId === project.id ? { text: `${name} ya está en «${project.name}».`, action: null, block: null } : propose({ type: "assign", taskId, projectId: project.id }, "", `¿Paso ${name} a «${project.name}»?`);
      const active = Object.values(context.snapshot.projects).filter((item) => item.status === "active").slice(0, 4);
      return active.length ? { text: `¿En qué proyecto pongo ${name}?`, action: null, block: choice(active.map((item) => option(item.name, { do: "act", action: { type: "assign", taskId, projectId: item.id }, reply: `Hecho, está en «${item.name}».` }))) } : { text: "Todavía no tienes proyectos activos.", action: null, block: null };
    }
    case "repeat": return propose({ type: "repeat", taskId, repeat: extra.repeat ?? null }, "", extra.repeat ? `¿Repito ${name}?` : `¿Dejo de repetir ${name}?`);
    case "prioritize": { const level = ({ high: 3, medium: 2, low: 1 } as const)[extra.value as "high"]; return level ? propose({ type: "prioritize", taskId, priority: level }, `Tenido en cuenta para ${name}.`, "") : { text: "", action: null, block: null }; }
    case "tag": return propose({ type: "tag", taskId, tag: extra.value ?? "" }, `Etiqueta puesta en ${name}.`, "");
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
    const ids = item.refs.map((ref) => context.refs.get(ref)).filter((id): id is string => !!id && !!snapshot.tasks[id!] && isOpen(snapshot.tasks[id!]!));
    const pair = item.intent === "merge" || item.intent === "depend";
    if (ids.length === 0) { pending.push(unknownTask(item.intent, item.said, context)); continue; }
    if (ids.length > 1 && !pair) {
      pending.push({ text: "¿A cuál te refieres?", block: choice(ids.slice(0, 4).map((id) => option(snapshot.tasks[id]!.title, { do: "intent", intent: item.intent, taskId: id, date: item.date, time: item.time }))) });
      continue;
    }
    taskId = ids[0]!;
    if (item.intent === "decompose") { decompose.push(taskId); continue; }
    const result = resolveIntent(item.intent, taskId, { date: item.date, time: item.time, otherId: ids[1], projectId: item.project && context.refs.get(item.project), repeat: item.repeat, value: item.value }, context);
    if (result.action) {
      actions.push(result.action);
      if (item.intent === "start" && result.block) pending.push({ text: "", block: result.block });
      if (item.intent === "complete" || item.intent === "progress") { progress = true; said.push(result.text.replace(` ${AFTER_PROGRESS}`, "")); } else said.push(result.text);
    } else if (result.block) pending.push({ text: result.text, block: result.block });
    else undone.push(result.text);
  }

  for (const item of understood.project_actions) {
    const project: Project | undefined = item.ref ? snapshot.projects[context.refs.get(item.ref) ?? ""] : undefined;
    if (item.intent === "create") {
      const twin = Object.values(snapshot.projects).find((other) => sameTask(item.name, other.name) === "yes" && other.status !== "archived");
      if (twin) undone.push(`«${twin.name}» ya existe.`);
      else if (item.name) pending.push({ text: `¿Creo el proyecto «${item.name}»?`, block: confirm({ type: "project", name: item.name, taskId: null }, snapshot) });
      continue;
    }
    if (!project) { undone.push(`No encuentro el proyecto «${item.name}».`); continue; }
    const status = ({ pause: "paused", resume: "active", finish: "done", archive: "archived" } as const)[item.intent];
    const left = Object.values(snapshot.tasks).filter((task) => task.projectId === project.id && isOpen(task)).length;
    if (item.intent === "finish" && left) {
      const close = (label: string, open: "release" | "archive" | "keep"): Option => option(label, { do: "act", action: { type: "project_status", projectId: project.id, status: "done", open }, reply: `«${project.name}», terminado.` });
      pending.push({ text: `«${project.name}» tiene ${left === 1 ? "una tarea pendiente" : "tareas pendientes"}. ¿Qué hago con ${left === 1 ? "ella" : "ellas"} al cerrarlo?`, block: choice([close("Sacarlas y seguir con ellas", "release"), close("Archivarlas", "archive"), close("Dejarlas dentro", "keep"), option("No cerrarlo", { do: "reply", text: "Vale, sigue abierto." })]) });
      continue;
    }
    pending.push({ text: { pause: `¿Pongo «${project.name}» en pausa?`, resume: `¿Retomamos «${project.name}»?`, finish: `¿Doy «${project.name}» por terminado?`, archive: `¿Archivo «${project.name}»?` }[item.intent], block: confirm({ type: "project_status", projectId: project.id, status }, snapshot) });
  }

  const habits = habitTurn(understood.habit_actions, context, blankDraft);
  actions.push(...habits.actions); pending.push(...habits.pending); said.push(...habits.said); undone.push(...habits.undone);

  const drafts = draftsFrom(understood, context);
  const already = drafts.filter((draft) => draft.sameAs && draft.useExisting);
  const fresh = drafts.filter((draft) => !already.includes(draft));
  const tasks = drafts.filter((draft) => draft.type === "task");
  const review = drafts.length >= 3 || fresh.some(isDoubtful) || already.some((draft) => draft.deadline && draft.deadline !== snapshot.tasks[draft.sameAs!]!.deadline);
  let saved = false;
  if (review) {
    pending.unshift({ text: `${warm ? "Vamos a quitarle un poco de peso a todo esto. " : ""}${found(drafts.length)}${warm ? " Guárdalo y te propongo una sola cosa pequeña." : ""}`, block: { type: "review", items: drafts, status: "open" } });
  } else {
    if (fresh.length) { actions.push({ type: "create", drafts: fresh, reviewed: false }); saved = true; said.push(savedText(fresh, warm, today, snapshot)); }
    for (const draft of already) { taskId = draft.sameAs; said.push(`«${snapshot.tasks[draft.sameAs!]!.title}» ya la tenía apuntada, así que no la repito.`); }
    if (understood.local?.reminder && tasks.length) said.push("Todavía no puedo avisarte, pero la verás en Inicio.");
  }

  if (understood.best_time) pending.push({ text: "Bueno saberlo. ¿Lo tengo en cuenta siempre?", block: { type: "confirm", action: { type: "remember", key: "daypart", value: understood.best_time }, rev: "", status: "open" } });
  if (understood.hypothetical) {
    const idea: DraftItem = { ...blankDraft(context.newId()), type: "intention", title: understood.hypothetical };
    pending.push({ text: "Suena a idea, no a tarea, así que no la he guardado. ¿Quieres que la conserve?", block: choice([option("Guardar como intención", { do: "act", action: { type: "create", drafts: [idea], reviewed: true }, reply: "Guardada, sin compromiso." }), option("Solo pensaba en alto", { do: "reply", text: "Perfecto, se queda en eso." })]) });
  }

  const question = understood.local?.question;
  const answers = understood.asks_day ? [dayText(snapshot, understood.asks_day, today)] : [];
  if (understood.asks_day) suggestions.push(option("Verlo en el calendario", { do: "go", href: `/calendario?vista=dia&dia=${understood.asks_day}` }));
  if (question === "memory") { said.push("Todo lo que recuerdo de ti está en Ajustes. Ahí puedes cambiarlo o borrarlo."); suggestions.push(option("Ver lo que recuerdas", { do: "go", href: "/ajustes#memoria" })); }
  if (question === "unknown" && !pending.length && !said.length) { said.push("En modo demo no sé responder a eso. Puedo ordenar lo que me cuentes o proponerte por dónde empezar."); suggestions.push(option("¿Por dónde empiezo?", { do: "next" })); }

  if (understood.asks_app) { const about = aboutProgress(understood.asks_app, understood.asks_item, snapshot, today, understood.asks_period); answers.push(about.text); if (about.option) suggestions.push(about.option); }

  const wantsNext = understood.wants_next || understood.asks_app === "level" || understood.asks_app === "next_week" || !!understood.energy_request || overwhelmed || already.length > 0;
  if (progress && !pending.length) pending.push({ text: AFTER_PROGRESS, block: afterProgress() });
  else if (wantsNext && !decompose.length && !pending.some(({ block }) => block.type !== "review" && block.type !== "confirm")) {
    const lead = understood.energy_request === "low" ? "Con poca energía, algo muy pequeño." : warm && !review ? "No hace falta resolverlo entero ahora. Solo esto:" : understood.emotion === "ready" ? "Vamos." : "Yo empezaría por aquí.";
    // After a review the next step appears once the list is saved.
    if (!review) pending.push({ text: lead, block: nextBlock(understood.wants_next || overwhelmed || understood.energy_request ? null : taskId) });
  }
  if (overwhelmed && !context.rescueOffered) suggestions.push(RESCUE);
  // A bare day may be a limit or a plan. It is kept as a limit, and one tap says otherwise.
  const [only] = fresh;
  if (saved && fresh.length === 1 && only!.type === "task" && only!.dateKind === "deadline" && only!.deadline) suggestions.push(option("No es el límite, lo haré ese día", { do: "act", action: { type: "plan", taskId: only!.id, day: only!.deadline, start: only!.time, minutes: null, notDeadline: true }, reply: `Hecho: lo tienes para ${relativeDay(only!.deadline, today)}, sin fecha límite.` }));
  if (saved && !pending.length) suggestions.push(option("¿Por dónde empiezo?", { do: "next" }));
  if (!said.length && !answers.length && !pending.length && !decompose.length && !undone.length) {
    said.push(demo ? "No lo he entendido del todo. Puedes contármelo de otra forma o elegir algo de aquí." : "");
    if (demo) suggestions.push(option("¿Por dónde empiezo?", { do: "next" }), RESCUE);
  }

  const [first, ...queue] = pending;
  const local = [...said, ...answers, first?.text ?? ""].filter(Boolean);
  // With AI the model writes the reply, but a question about a specific change is always ours.
  const ours = first && (first.block.type === "confirm" || first.block.type === "choice") ? first.text : "";
  // A model may claim a change is done or already confirmed: next to a confirmation, its words are left out.
  // The same with figures: it does not see them, so it could only make them up.
  const text = demo || !understood.reply || understood.asks_app || first?.block.type === "confirm" ? local.join(" ") : [understood.reply, ...answers, ours && !understood.reply.includes("?") ? ours : ""].filter(Boolean).join(" ");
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
  return { id, type: "task", title: "", category: "Personal", priority: null, deadline: null, dateKind: "deadline", unclear: false, dateGuessed: false, time: null, estimateMin: 20, energy: "medium", startDifficulty: 2, firstStep: null, projectId: null, projectSteps: [], dependsOn: null, dependencyConfirmed: false, sameAs: null, useExisting: false, applyDate: false };
}

const NUMBERS = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];
const found = (count: number) => `He encontrado ${NUMBERS[count] ?? count} ${count === 1 ? "cosa" : "cosas"} que podemos organizar.`;
function savedText(drafts: DraftItem[], warm: boolean, today: string, snapshot: Snapshot): string {
  const count = (type: DraftItem["type"]) => drafts.filter((draft) => draft.type === type).length;
  const parts: string[] = [];
  if (count("concern")) parts.push(warm || count("concern") === drafts.length ? "Normal que eso pese. Lo dejo anotado, sin convertirlo en tarea." : "La preocupación queda anotada, no como tarea.");
  const tasks = count("task");
  const [first] = drafts;
  if (tasks === 1 && drafts.length === 1 && first!.unclear) parts.push("Lo dejo en la Bandeja. Ya le darás forma cuando quieras.");
  else if (tasks === 1 && drafts.length === 1 && first!.dateKind !== "deadline" && first!.deadline) parts.push(`Apuntado en el calendario: ${relativeDay(first!.deadline, today)}${first!.time ? ` a las ${first!.time}` : ""}.`);
  else if (tasks === 1 && drafts.length === 1 && first!.projectId && snapshot.projects[first!.projectId]) parts.push(`Guardado en «${snapshot.projects[first!.projectId]!.name}».`);
  else if (tasks) parts.push(tasks === 1 ? `Guardada, con un primer paso corto.` : `Guardadas las ${NUMBERS[tasks]}, cada una con un primer paso corto.`);
  else if (count("project")) parts.push("Esto tiene tamaño de proyecto: te propongo por dónde empezar.");
  else if (!count("concern")) parts.push("Guardado, sin compromiso.");
  return parts.join(" ");
}
function dayText(snapshot: Snapshot, day: string, today: string): string {
  const entries = entriesBetween(snapshot, day, day, today).filter((entry) => entry.open);
  const list = entries.map((entry) => `${entry.title}${entry.start ? ` a las ${entry.start}` : entry.kind === "deadline" ? " (fecha límite)" : ""}`);
  const when = relativeDay(day, today);
  return list.length ? `Para ${when} tienes: ${new Intl.ListFormat("es-ES").format(list.slice(0, 6))}${list.length > 6 ? ", y algo más" : ""}.` : `${capitalize(when)} no tienes nada apuntado.`;
}

const ASKS_ABOUT_TODAY = /\bhoy\b|\bagenda\b|\bcitas?\b|por d[oó]nde (empiezo|empezar)|qu[eé] (hago|me toca|toca)/i;
/** Only what the message may need: tasks it seems to mention, the current one and, if it asks about today, today's. */
export function relatedTasks(text: string, snapshot: Snapshot, focusId: string | null, now: Date, limit = 10): Task[] {
  const open = openTasks(snapshot);
  const pieces = text.split(/[\n.,;!?]| y /).filter((piece) => piece.trim());
  const picked = new Set<Task>();
  if (focusId && snapshot.tasks[focusId] && isOpen(snapshot.tasks[focusId])) picked.add(snapshot.tasks[focusId]);
  for (const piece of pieces) for (const task of mentioned(piece, open)) picked.add(task);
  if (ASKS_ABOUT_TODAY.test(text)) {
    const today = dayOf(now);
    for (const entry of entriesBetween(snapshot, today, today, today)) if (entry.open && entry.task) picked.add(entry.task);
  }
  return [...picked].slice(0, limit);
}

/** Names of the projects the message may be about. */
export function relatedProjects(text: string, snapshot: Snapshot, tasks: Task[], limit = 6): Project[] {
  const live = Object.values(snapshot.projects).filter((project) => project.status !== "archived");
  const picked = new Set(mentioned(text, live.map((project) => ({ ...project, title: project.name }))).map((project) => project.id));
  for (const task of tasks) if (task.projectId) picked.add(task.projectId);
  if (/\bproyectos?\b/i.test(text)) for (const project of live) picked.add(project.id);
  return live.filter((project) => picked.has(project.id)).slice(0, limit);
}

/** Whether to offer a gentle return instead of the usual Home. */
export function isReturning(lastActiveDay: string | null, today: string): boolean {
  return !!lastActiveDay && addDays(lastActiveDay, 3) <= today;
}
