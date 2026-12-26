import type { Understood } from "@/ai/contract";
import { nextMonday, permissionOf, problemWith, versionOf } from "./actions";
import { blocksOf, entriesBetween, proposeTimes } from "./calendar";
import { addDays, clock, dayOf, instantOf, longDay, relativeDay, timeOf } from "./dates";
import { isQuietTime } from "./notices";
import { hoursOn, preferencesOf, workDayFrom } from "./preferences";
import { isOpen } from "./progress";
import { areaFor } from "./corrections";
import { aboutProgress } from "./converse-progress";
import { habitTurn } from "./converse-habits";
import { hasRecipe } from "./steps";
import { capitalize, mentioned, sameTask } from "./text";
import type { Action, Block, DraftItem, Effect, Level, Option, Project, Repeat, Snapshot, Task, TaskIntent, TaskReminder, Tone } from "./types";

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
      id: ids[index]!, type: item.type, title: capitalize(item.title), category: areaFor(item.title, item.category, context.snapshot.memories), priority: item.priority === 2 ? null : item.priority as Level,
      deadline: item.deadline, dateKind: item.date_kind, unclear: item.unclear, dateGuessed: !!item.deadline && !item.deadline_explicit, time: item.time, estimateMin: context.source === "demo" && !hasRecipe(item.title) ? preferencesOf(context.snapshot).defaultMinutes : item.estimate_min, energy: item.energy,
      startDifficulty: item.start_difficulty as DraftItem["startDifficulty"], firstStep: item.first_step ? { title: item.first_step, minutes: item.first_step_min } : null,
      projectId: (item.project && context.refs.get(item.project)) || null, projectSteps: item.project_steps, dependsOn: item.depends_on === null ? null : ids[item.depends_on] ?? null, dependencyConfirmed: false,
      sameAs: twin?.task.id ?? null, useExisting: twin?.same === "yes", applyDate: false, reminder: item.remind ? reminderAt(item.remind.day, item.remind.time, context) : null,
    };
  });
}
/** Without a time, when the day begins. Without a day, the next time it is that hour. Null when there is nothing to go by. */
export function reminderAt(day: string | null, time: string | null, { snapshot, now }: Pick<Context, "snapshot" | "now">): TaskReminder | null {
  if (!day && !time) return null;
  const today = dayOf(now), at = time ?? hoursOn(preferencesOf(snapshot), day!).start;
  if (day && day > today) return { day, time: at };
  return at > timeOf(now) ? { day: today, time: at } : day ? null : { day: addDays(today, 1), time: at };
}
const reminderText = (at: TaskReminder, today: string) => `Te aviso ${relativeDay(at.day, today)} a las ${clock(at.time)}, si tienes Nexto abierto.`;
/** A time chosen by hand works in quiet hours too, but the user is told and can prefer to wait. */
function quietBlock(taskId: string, at: TaskReminder, snapshot: Snapshot): { text: string; block: Block } | null {
  const preferences = preferencesOf(snapshot);
  if (!isQuietTime(preferences, at.time)) return null;
  return { text: "Está dentro de tu horario tranquilo. ¿Te aviso igualmente?", block: choice([option("Sí, a esa hora", { do: "reply", text: "Vale, a esa hora." }), option(`Espera a las ${clock(preferences.quietEnd)}`, { do: "act", action: { type: "task_remind", taskId, at: { ...at, wait: true } }, reply: `Hecho. Te lo digo cuando sean las ${clock(preferences.quietEnd)}.` })]) };
}
function whenToRemind(taskId: string, context: Context): Block {
  const today = dayOf(context.now), { start } = hoursOn(preferencesOf(context.snapshot), addDays(today, 1));
  const at = (day: string, time: string) => option(`${capitalize(relativeDay(day, today))} a las ${clock(time)}`, { do: "act", action: { type: "task_remind", taskId, at: { day, time } }, reply: reminderText({ day, time }, today) });
  return choice([...(timeOf(context.now) < "17:00" ? [at(today, "18:00")] : []), at(addDays(today, 1), start), at(addDays(today, 7), start), option("Sin aviso", { do: "reply", text: "Vale, sin aviso." })]);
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
    return { text: question || `¿Lo hago con ${name}?`, action: null, block: { type: "confirm", action, rev: versionOf(action, context.snapshot), status: "open" } as Block };
  };
  switch (intent) {
    case "complete": return propose({ type: "complete", taskId }, `¡Bien! ${name} está terminada. ${AFTER_PROGRESS}`, "", afterProgress());
    case "progress": return propose({ type: "progress", taskId }, `Eso cuenta: queda apuntado en ${name}. ${AFTER_PROGRESS}`, "", afterProgress());
    case "still_open": return { text: `${warm ? `Sin prisa, ${name} sigue ahí.` : `${name} sigue pendiente.`} ¿Qué te ayudaría ahora?`, action: null, block: unstick() };
    case "obstacle": return { text: `${warm ? "Pasa a menudo, y no dice nada malo de ti. " : ""}Vamos a hacer que ${name} cueste menos.`, action: null, block: unstick() };
    case "change_date": case "plan": {
      if (!extra.date) {
        const to = (date: string, time: string | null = null): Effect => ({ do: "intent", intent, taskId, date, time });
        if (intent === "plan") { const times = proposeTimes(context.snapshot, { minutes: Math.min(120, task.estimateMin), work: task.category === "Trabajo", now: context.now }); if (times.length) return { text: `¿Cuándo quieres ponerte con ${name}?`, action: null, block: choice([...times.map(({ day, start }) => option(`${capitalize(relativeDay(day, today))}${start ? ` a las ${clock(start)}` : ""}`, to(day, start))), option("Dejarla como está", { do: "reply", text: "Vale, no toco nada." })]) }; }
        return { text: intent === "plan" ? `¿Cuándo quieres ponerte con ${name}?` : `¿Para cuándo dejamos ${name}?`, action: null, block: choice([option("Mañana", to(addDays(today, 1))), option("La semana que viene", to(workDayFrom(preferencesOf(context.snapshot), nextMonday(today), addDays))), option("Dejarla como está", { do: "reply", text: "Vale, no toco nada." })]) };
      }
      const planned = blocksOf(context.snapshot, taskId).some((block) => task.repeat || block.day >= today);
      const when = `el ${longDay(extra.date)}${extra.time ? ` a las ${clock(extra.time)}` : ""}`;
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
    case "remind": {
      if (extra.value === "off") return task.reminder ? propose({ type: "task_remind", taskId, at: null }, `Hecho, sin aviso para ${name}.`, `¿Quito el aviso de ${name}?`) : { text: `${name} no tenía aviso.`, action: null, block: null };
      const at = reminderAt(extra.date, extra.time ?? null, context);
      if (!at) return { text: extra.date ? "Ese momento ya ha pasado. ¿Cuándo te aviso?" : `¿Cuándo te aviso de ${name}?`, action: null, block: whenToRemind(taskId, context) };
      const result = propose({ type: "task_remind", taskId, at }, reminderText(at, today), `¿Pongo un aviso para ${name}?`);
      const quiet = result.action && quietBlock(taskId, at, context.snapshot);
      return quiet ? { ...result, text: `${result.text} ${quiet.text}`, block: quiet.block } : result;
    }
    case "start": return propose({ type: "start", taskId }, `A por ${name}.`, "", nextBlock(taskId));
    case "assign": {
      const project = extra.projectId ? context.snapshot.projects[extra.projectId] : undefined;
      if (project) return task.projectId === project.id ? { text: `${name} ya está en «${project.name}».`, action: null, block: null } : propose({ type: "assign", taskId, projectId: project.id }, "", `¿Paso ${name} a «${project.name}»?`);
      const active = Object.values(context.snapshot.projects).filter((item) => item.status === "active").slice(0, 4);
      return active.length ? { text: `¿En qué proyecto pongo ${name}?`, action: null, block: choice(active.map((item) => option(item.name, { do: "act", action: { type: "assign", taskId, projectId: item.id }, reply: `Hecho, está en «${item.name}».` }))) } : { text: "Todavía no tienes proyectos activos.", action: null, block: null };
    }
    case "repeat": return propose({ type: "repeat", taskId, repeat: extra.repeat ?? null }, "", extra.repeat ? `¿Repito ${name}?` : `¿Dejo de repetir ${name}?`);
    case "prioritize": { const level = new Map([["high", 3], ["medium", 2], ["low", 1]] as const).get(extra.value as "high"); return level ? propose({ type: "prioritize", taskId, priority: level }, `Tenido en cuenta para ${name}.`, "") : { text: "", action: null, block: null }; }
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
    pending.push({ text: `Vale, tono ${mode} en esta conversación. ¿Lo dejo así siempre?`, block: choice([option("Sí, siempre", { do: "tone", tone: understood.tone_request }), option("Solo por ahora", { do: "reply", text: "Hecho." })]) });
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
      if ((item.intent === "start" || item.intent === "remind") && result.block) pending.push({ text: "", block: result.block });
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
  // What the user prefers to be asked about becomes a question, whatever was understood.
  const free = habits.actions.filter((action) => permissionOf(action, snapshot) === "direct"), asked = habits.actions.filter((action) => !free.includes(action));
  for (const action of asked) pending.push({ text: action.type === "habit" ? `¿Creo el hábito «${action.name}»?` : "¿Lo apunto?", block: confirm(action, snapshot) });
  actions.push(...free); pending.push(...habits.pending); if (!asked.length) said.push(...habits.said); undone.push(...habits.undone);
  if (understood.app_request) appRequest(understood.app_request, context, { actions, said, pending, undone, suggestions });

  const drafts = draftsFrom(understood, context);
  const already = drafts.filter((draft) => draft.sameAs && draft.useExisting);
  const fresh = drafts.filter((draft) => !already.includes(draft));
  const review = drafts.length >= 3 || fresh.some(isDoubtful) || already.some((draft) => draft.deadline && draft.deadline !== snapshot.tasks[draft.sameAs!]!.deadline) || (fresh.length > 0 && permissionOf({ type: "create", drafts: fresh, reviewed: false }, snapshot) !== "direct");
  let saved = false;
  if (review) {
    pending.unshift({ text: `${warm ? "Vamos a quitarle un poco de peso a todo esto. " : ""}${found(drafts.length)}${warm ? " Guárdalo y te propongo una sola cosa pequeña." : ""}`, block: { type: "review", items: drafts, status: "open" } });
  } else {
    if (fresh.length) { actions.push({ type: "create", drafts: fresh, reviewed: false }); saved = true; said.push(savedText(fresh, warm, today, snapshot)); }
    for (const draft of already) { taskId = draft.sameAs; said.push(`«${snapshot.tasks[draft.sameAs!]!.title}» ya la tenía apuntada, así que no la repito.`); }
    understood.new_items.forEach((item, index) => {
      const draft = drafts[index]!;
      if (!item.remind || draft.type !== "task") return;
      const id = already.includes(draft) ? draft.sameAs! : draft.id;
      if (!draft.reminder) { pending.push({ text: "¿Cuándo te aviso?", block: whenToRemind(id, context) }); return; }
      if (already.includes(draft)) actions.push({ type: "task_remind", taskId: id, at: draft.reminder });
      if (preferencesOf(snapshot).reminders) said.push(reminderText(draft.reminder, today));
      else { said.push("El aviso queda puesto, pero ahora tienes los avisos apagados."); suggestions.push(open("open_notices")); }
      const quiet = quietBlock(id, draft.reminder, snapshot);
      if (quiet) pending.push(quiet);
    });
  }

  if (understood.best_time) pending.push({ text: "Bueno saberlo. ¿Lo tengo en cuenta siempre?", block: { type: "confirm", action: { type: "remember", key: "daypart", value: understood.best_time }, rev: "", status: "open" } });
  if (understood.hypothetical) {
    const idea: DraftItem = { ...blankDraft(context.newId()), type: "intention", title: understood.hypothetical };
    pending.push({ text: "Suena a idea, no a tarea, así que no la he guardado. ¿Quieres que la conserve?", block: choice([option("Guardar como intención", { do: "act", action: { type: "create", drafts: [idea], reviewed: true }, reply: "Guardada, sin compromiso." }), option("Solo pensaba en alto", { do: "reply", text: "Perfecto, se queda en eso." })]) });
  }

  const question = understood.local?.question;
  const answers = understood.asks_day ? [dayText(snapshot, understood.asks_day, today)] : [];
  if (understood.asks_day) suggestions.push(option("Verlo en el calendario", { do: "go", href: `/calendario?vista=dia&dia=${understood.asks_day}` }));
  if (question === "memory") { said.push("Todo lo que recuerdo de ti está en Configuración. Ahí puedes cambiarlo, dejar de usarlo o borrarlo."); suggestions.push(option("Ver lo que recuerdas", { do: "go", href: "/configuracion/asistente#memoria" })); }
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

const PLACES: Record<string, [string, string]> = {
  open_about: ["Sobre ti", "/configuracion/sobre-ti"], open_time: ["Tu tiempo", "/configuracion/tiempo"], open_assistant: ["Asistente", "/configuracion/asistente"], open_habits: ["Hábitos y rutinas", "/configuracion/habitos"], open_notices: ["Avisos y repasos", "/configuracion/avisos"],
  open_pet: ["Ajolote y reconocimientos", "/configuracion/ajolote"], open_look: ["Apariencia y comodidad", "/configuracion/apariencia"], open_data: ["Privacidad y datos", "/configuracion/datos"], open_memory: ["Lo que recuerdo de ti", "/configuracion/asistente#memoria"],
};
const open = (request: string) => option(`Abrir ${PLACES[request]![0]}`, { do: "go", href: PLACES[request]![1] });
const SIZES = ["normal", "large", "larger"] as const;
/** A few settings change by talking, with undo. For the rest, it takes the user there. */
function appRequest(request: NonNullable<Understood["app_request"]>, { snapshot, now }: Context, turn: { actions: Action[]; said: string[]; pending: { text: string; block: Block }[]; undone: string[]; suggestions: Option[] }) {
  if (PLACES[request]) { turn.said.push(`Eso está en Configuración, en «${PLACES[request][0]}».`); turn.suggestions.push(open(request)); return; }
  const preferences = preferencesOf(snapshot), size = SIZES.indexOf(preferences.textSize);
  const act = (action: Action, said: string) => { if (permissionOf(action, snapshot) === "direct") { turn.actions.push(action); turn.said.push(said); } else turn.pending.push({ text: "¿Lo cambio?", block: confirm(action, snapshot) }); };
  const hush = (until: string | null | "off", said: string) => act({ type: "silence", until }, said);
  switch (request) {
    case "theme_light": return act({ type: "look", key: "theme", value: "light" }, "Hecho, tema claro.");
    case "theme_dark": return act({ type: "look", key: "theme", value: "dark" }, "Hecho, tema oscuro.");
    case "theme_system": return act({ type: "look", key: "theme", value: "system" }, "Hecho. El tema será el de tu dispositivo.");
    case "text_normal": return act({ type: "look", key: "textSize", value: "normal" }, "Hecho, letra normal.");
    case "text_bigger": { const next = SIZES[size + 1]; if (next) act({ type: "look", key: "textSize", value: next }, "Hecho, letra más grande."); else turn.undone.push("Ya está en el tamaño más grande que tengo. Con el zoom del navegador puede crecer más."); return; }
    case "text_smaller": { const next = SIZES[size - 1]; if (next) act({ type: "look", key: "textSize", value: next }, "Hecho, letra más pequeña."); else turn.undone.push("Ya está en el tamaño más pequeño que tengo."); return; }
    case "silence_hour": return hush(new Date(now.getTime() + 3_600_000).toISOString(), "Hecho, una hora sin avisos.");
    case "silence_tomorrow": return hush(tomorrowStart(snapshot, now), "Hecho, sin avisos hasta mañana.");
    case "silence_on": return hush(null, "Hecho, sin avisos hasta que me digas.");
    case "silence_off": if (preferences.silence) return hush("off", "Hecho, los avisos vuelven a funcionar."); turn.undone.push(preferences.reminders ? "Los avisos no estaban en silencio." : "Los avisos están apagados del todo en Configuración."); if (!preferences.reminders) turn.suggestions.push(open("open_notices"));
  }
}
export function tomorrowStart(snapshot: Snapshot, now: Date): string { const day = addDays(dayOf(now), 1); return instantOf(day, hoursOn(preferencesOf(snapshot), day).start); }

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
  else if (tasks === 1 && drafts.length === 1 && first!.dateKind !== "deadline" && first!.deadline) parts.push(`Apuntado en el calendario: ${relativeDay(first!.deadline, today)}${first!.time ? ` a las ${clock(first!.time)}` : ""}.`);
  else if (tasks === 1 && drafts.length === 1 && first!.projectId && snapshot.projects[first!.projectId]) parts.push(`Guardado en «${snapshot.projects[first!.projectId]!.name}».`);
  else if (tasks) parts.push(tasks === 1 ? `Guardada, con un primer paso corto.` : `Guardadas las ${NUMBERS[tasks]}, cada una con un primer paso corto.`);
  else if (count("project")) parts.push("Esto tiene tamaño de proyecto: te propongo por dónde empezar.");
  else if (!count("concern")) parts.push("Guardado, sin compromiso.");
  return parts.join(" ");
}
function dayText(snapshot: Snapshot, day: string, today: string): string {
  const entries = entriesBetween(snapshot, day, day, today).filter((entry) => entry.open);
  const list = entries.map((entry) => `${entry.title}${entry.start ? ` a las ${clock(entry.start)}` : entry.kind === "deadline" ? " (fecha límite)" : ""}`);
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
