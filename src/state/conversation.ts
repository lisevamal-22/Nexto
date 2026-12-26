import { AssistantError, askAssistant } from "@/ai/client";
import { CommentSchema, MAX_TEXT, normalizeSteps, normalizeUnderstood, StepsSchema, UnderstoodSchema, type Understood } from "@/ai/contract";
import { understandLocally } from "@/ai/local-understanding";
import { perform, performAll, permissionOf, problemWith, versionOf } from "@/domain/actions";
import { upcomingBlock } from "@/domain/calendar";
import { mergeChanges, type Changes } from "@/domain/changes";
import { converse, nextBlock, relatedProjects, relatedTasks, resolveIntent, type Context } from "@/domain/converse";
import { answer, isAnalysis, safeComment } from "@/domain/analytics/answers";
import { dayOf } from "@/domain/dates";
import { habitForModel, relatedHabits } from "@/domain/converse-habits";
import { count } from "@/data/usage";
import { categoryHabits, guessesOf, topicsOf } from "@/domain/corrections";
import { FOR_NOW, forNow, forNowSaid, inUse, untilText } from "@/domain/for-now";
import { memoryText } from "@/domain/patterns";
import { isOpen } from "@/domain/progress";
import { isSensitive, needsUrgentHelp, URGENT_REPLY } from "@/domain/safety";
import { decomposeLocally, startSmall } from "@/domain/steps";
import type { Action, Block, Effect, Message } from "@/domain/types";
import { asksFirst } from "@/domain/autonomy";
import { conversationOf, preferencesOf } from "./selectors";
import { SILENT, type AppState, type Core } from "./types";

type Conversation = Pick<AppState, "send" | "cancel" | "choose" | "answerConfirm" | "updateReview" | "saveReview" | "dismissReview" | "discuss" | "deleteHistory" | "split">;
let request: AbortController | null = null;

const WHY_NOT: Record<AssistantError["reason"], string> = {
  locked: "Hay que volver a escribir el código de la IA, en Configuración.", minute: "Vamos muy deprisa. Espera un minuto antes de volver a preguntar a la IA.", day: "La IA ya no contesta más hoy: se ha llegado al límite del día. Mañana vuelve.",
  offline: "Sin conexión, la IA no puede contestar.", unavailable: "La IA no responde ahora mismo.",
};
export function conversationSlice({ set, get, uid, tools, base, commit, persist, event, withTask }: Core): Conversation {
  const tone = () => get().sessionTone ?? preferencesOf(get().snapshot).tone;
  const context = (refs: ReadonlyMap<string, string> = new Map(), source: Context["source"] = "demo"): Context => ({ snapshot: get().snapshot, tone: tone(), now: new Date(), refs, source, rescueOffered: get().rescueOffered, newId: uid });

  /** Adds messages at the end, always later than the last one so the order survives a reload. */
  function addMessages(...messages: Partial<Message>[]) {
    const last = conversationOf(get().snapshot).at(-1);
    const start = Math.max(Date.now(), last ? Date.parse(last.createdAt) + 1 : 0);
    const records = messages.map((message, index): Message => ({ ...base(), role: "assistant", text: "", source: get().mode, itemIds: [], changeId: null, block: null, queue: [], suggestions: [], taskId: null, ...message, createdAt: new Date(start + index).toISOString() }));
    commit({ messages: Object.fromEntries(records.map((record) => [record.id, record])) }, SILENT);
  }
  /** Says something. When it leaves nothing to answer, the next waiting block takes its place. */
  function post(text: string, extra: Partial<Message> = {}) {
    let { block = null, queue = [] } = extra;
    if (!block && queue.length) { const [first, ...rest] = queue; text = `${text} ${first!.text}`.trim(); block = first!.block; queue = rest; }
    addMessages({ ...extra, text, block, queue });
  }
  function patchMessage(id: string, patch: Partial<Message>): Changes {
    const message = get().snapshot.messages[id];
    return message ? { messages: { [id]: { ...message, ...patch } } } : {};
  }
  const closed = (block: Block, status: "done" | "dismissed") => ({ ...block, status }) as Block;
  const urgent = (text: string) => addMessages({ role: "user", source: "user", text }, { text: URGENT_REPLY, source: "safety" });

  /** Applies what the permission layer allows directly. The rest never gets here. */
  function applyDirect(actions: Action[]): { changeId: string | null; itemIds: string[] } {
    const { snapshot } = get();
    const allowed = actions.filter((action) => permissionOf(action, snapshot) === "direct" && !problemWith(action, snapshot, new Date()));
    if (!allowed.length) return { changeId: null, itemIds: [] };
    const result = performAll(allowed, snapshot, tools());
    return { changeId: commit(result.changes, { ...result, actor: "assistant" }), itemIds: allowed.some((action) => action.type === "create") ? result.itemIds : [] };
  }

  async function takeTurn(text: string, understood: Understood, refs: ReadonlyMap<string, string>, source: Context["source"]) {
    if (understood.urgent_help) return urgent(text);
    if (understood.energy_request) get().setEnergy(understood.energy_request);
    const turn = converse(understood, context(refs, source));
    if (understood.tone_request) set({ sessionTone: understood.tone_request });
    if (understood.emotion === "overwhelmed" || understood.emotion === "stuck") set((state) => ({ situation: { ...state.situation, obstacle: "motivation" } }));
    if (turn.suggestions.some((item) => item.effect.do === "go" && item.effect.href === "/rescate")) set({ rescueOffered: true });
    const applied = applyDirect(turn.actions);
    const guesses = Object.assign({}, ...[turn.block, ...turn.queue.map((item) => item.block)].map((block) => (block?.type === "review" ? guessesOf(block.items) : {})), ...(applied.itemIds.length ? turn.actions.map((action) => (action.type === "create" && !action.done ? guessesOf(action.drafts) : {})) : []));
    const suggestions = turn.suggestions.length < 3 ? [...turn.suggestions, ...offerForNow(text)] : turn.suggestions;
    addMessages({ role: "user", source: "user", text }, ...(turn.reply || turn.block ? [{ text: turn.reply, source, ...applied, block: turn.block, queue: turn.queue, suggestions, taskId: turn.taskId, ...(Object.keys(guesses).length ? { guesses } : {}) }] : []));
    for (const taskId of turn.decompose) await splitTask(taskId, true);
    if (source === "ai" && understood.asks_app && isAnalysis(understood.asks_app)) await remark(understood.asks_app, understood.asks_period);
  }

  /** Something true for a few days is offered, never kept without asking. */
  function offerForNow(text: string): Message["suggestions"] {
    const today = dayOf(new Date()), said = forNowSaid(text, today);
    if (!said || forNow(get().snapshot, new Date()) === said.value) return [];
    const until = untilText(said.until, today).replace(", incluido", "");
    return [{ label: `Tenerlo en cuenta ${until.charAt(0).toLowerCase()}${until.slice(1)}`, effect: { do: "act", action: { type: "remember", key: FOR_NOW, ...said }, reply: `Hecho. ${until} te propongo cosas ${said.value === "tired" ? "más ligeras" : "más cortas"}. Después se quita solo.` } }];
  }

  /** After the same correction several times, asks once if it is always so. Saying nothing is also an answer. */
  function offerArea(ids: string[]): Message["suggestions"] {
    const { snapshot } = get();
    if (!preferencesOf(snapshot).detectPatterns) return [];
    const words = new Set(ids.flatMap((id) => (snapshot.tasks[id] ? topicsOf(snapshot.tasks[id].title) : []))), found = categoryHabits(snapshot).find(({ word }) => words.has(word) && !snapshot.memories[`category:${word}`]);
    return found ? [{ label: `Poner siempre lo de «${found.word}» en ${found.category}`, effect: { do: "act", action: { type: "remember", key: `category:${found.word}`, value: found.category }, reply: "Hecho. Lo tienes en «Lo que recuerdo de ti», por si cambias de idea." } }] : [];
  }

  /** Only with permission: the model sees the totals of that answer and may add a sentence below. The figures stay ours. */
  async function remark(question: Parameters<typeof answer>[0], asked: Understood["asks_period"]) {
    const { snapshot } = get(), { figures, period } = answer(question, asked, snapshot, dayOf(new Date())), said = conversationOf(snapshot).at(-1);
    if (!preferencesOf(snapshot).aiComments || !figures.length || !said || isSensitive(snapshot, new Date())) return;
    try {
      const comment = safeComment((await askAssistant({ action: "comment", question, period, figures: figures.slice(0, 12) }, CommentSchema)).comment, figures);
      const now = get().snapshot.messages[said.id];
      if (comment && now) commit(patchMessage(said.id, { text: `${now.text} ${comment}` }), SILENT);
    } catch { /* The answer is already complete without it. */ }
  }

  async function splitTask(taskId: string, talk: boolean) {
    const task = get().snapshot.tasks[taskId];
    if (!task) return;
    let steps = decomposeLocally(task.title);
    if (get().mode === "ai") {
      set({ thinking: true });
      try { const answer = normalizeSteps((await askAssistant({ action: "decompose", task: task.title }, StepsSchema)).steps); if (answer.length >= 2) steps = answer; }
      catch { get().notify("La IA no responde ahora. He usado una división sencilla."); }
      finally { set({ thinking: false }); }
    }
    if (preferencesOf(get().snapshot).smallSteps) steps = startSmall(task.title, steps);
    const action: Action = { type: "steps", taskId, steps };
    const problem = problemWith(action, get().snapshot, new Date());
    if (problem) return talk ? post(problem) : get().notify(problem);
    if (talk && asksFirst("steps", get().snapshot)) return post(`¿Divido «${task.title}» así?`, { taskId, block: { type: "confirm", action, rev: versionOf(action, get().snapshot), status: "open" } });
    const result = perform(action, get().snapshot, tools());
    const changeId = commit(result.changes, { ...result, actor: "assistant", ...(talk ? {} : { toast: "Dividida en pasos." }) });
    if (!talk) return;
    const levels = steps.every((step) => step.level);
    post(levels ? `«${task.title}» tiene tres versiones. Con cualquiera de ellas, el día ya cuenta.` : `He dividido «${task.title}» en pasos sueltos. Cambia lo que quieras.`, { block: { type: "steps", taskId, status: "open" }, changeId, taskId, suggestions: [{ label: "Empezar por aquí", effect: { do: "next" } }] });
    set((state) => ({ situation: { ...state.situation, lastTaskId: taskId } }));
  }

  async function run(effect: Effect, queue: Message["queue"]): Promise<string | null> {
    switch (effect.do) {
      case "go": return effect.href;
      case "reply": post(effect.text, { queue }); return null;
      case "next": post(effect.reply ?? "Yo seguiría por aquí.", { block: nextBlock(), queue }); return null;
      case "tone": get().setTone(effect.tone); post("Hecho. Puedes cambiarlo en Configuración.", { queue }); return null;
      case "smaller": await get().makeSmaller(effect.taskId); post("Más pequeño, así:", { block: nextBlock(effect.taskId), taskId: effect.taskId, queue }); return null;
      case "decompose": await splitTask(effect.taskId, true); return null;
      case "act": {
        const problem = problemWith(effect.action, get().snapshot, new Date());
        if (problem) { post(problem, { queue }); return null; }
        const result = perform(effect.action, get().snapshot, tools());
        const changeId = commit(result.changes, { ...result, actor: "assistant" });
        post(effect.reply, { changeId, itemIds: effect.action.type === "create" && !effect.action.done ? result.itemIds : [], block: effect.next ? nextBlock() : null, queue });
        return null;
      }
      case "act_all": {
        const ready = effect.actions.filter((action) => !problemWith(action, get().snapshot, new Date()));
        if (!ready.length) { post(problemWith(effect.actions[0]!, get().snapshot, new Date()) ?? "No ha cambiado nada.", { queue }); return null; }
        const result = performAll(ready, get().snapshot, tools());
        const changeId = commit(result.changes, { ...result, actor: "assistant" });
        post(effect.reply, { changeId, queue });
        return null;
      }
      case "intent": {
        if (effect.intent === "decompose") { await splitTask(effect.taskId, true); return null; }
        const result = resolveIntent(effect.intent, effect.taskId, { date: effect.date, time: effect.time }, context());
        const applied = result.action ? applyDirect([result.action]) : {};
        post(result.text, { ...applied, block: result.block, taskId: effect.taskId, queue });
        return null;
      }
    }
  }

  return {
    async send(raw, offline = false) {
      const text = raw.trim();
      if (!text) return { ok: false, message: "Escribe lo que tengas en la cabeza, aunque sea una palabra." };
      if (text.length > MAX_TEXT) return { ok: false, message: "Es mucho texto de una vez. Prueba a contármelo en dos partes." };
      if (needsUrgentHelp(text)) { urgent(text); return { ok: true }; }
      const { snapshot, mode } = get();
      const today = dayOf(new Date());
      const messages = conversationOf(snapshot);
      const focus = messages.findLast((message) => message.taskId)?.taskId ?? get().situation.lastTaskId ?? null;
      const focusId = focus && snapshot.tasks[focus] && isOpen(snapshot.tasks[focus]) ? focus : null;
      if (mode === "demo" || offline) {
        const open = Object.values(snapshot.tasks).filter(isOpen), projects = Object.values(snapshot.projects).filter((project) => project.status !== "archived");
        const habits = Object.values(snapshot.habits).filter((habit) => habit.status === "active"), routines = Object.values(snapshot.routines).filter((routine) => routine.status !== "archived");
        await takeTurn(text, understandLocally({ text, today, focus: focusId, tasks: open.map(({ id, title }) => ({ ref: id, title })), projects: projects.map(({ id, name }) => ({ ref: id, name })), habits: habits.map(({ id, name }) => ({ ref: id, title: name })), routines: routines.map(({ id, name }) => ({ ref: id, name })) }), new Map([...open, ...projects, ...habits, ...routines].map(({ id }) => [id, id])), "demo");
        return { ok: true };
      }
      const controller = new AbortController();
      request = controller;
      set({ thinking: true });
      try {
        const related = relatedTasks(text, snapshot, focusId, new Date());
        const kept = new Set(preferencesOf(snapshot).keptPrivate), open = ({ id }: { id: string }) => !kept.has(id);
        const projects = relatedProjects(text, snapshot, related).filter(open);
        const found = relatedHabits(text, snapshot, new Date()), habits = found.habits.filter(open), routines = found.routines.filter(open);
        const refs = new Map([...habits.map((habit, index) => [`h${index + 1}`, habit.id] as const), ...routines.map((routine, index) => [`r${index + 1}`, routine.id] as const), ...related.map((task, index) => [`t${index + 1}`, task.id] as const), ...projects.map((project, index) => [`p${index + 1}`, project.id] as const)]);
        const understood = normalizeUnderstood(await askAssistant({
          action: "converse", text, tone: tone(), energy: preferencesOf(snapshot).energy, today,
          turns: messages.filter((message) => message.source !== "safety" && message.text).slice(-4).map(({ role, text: said }) => ({ role, text: said })),
          tasks: related.map((task, index) => { const block = upcomingBlock(snapshot, task, today); return { ref: `t${index + 1}`, title: task.title, deadline: task.deadline ?? (task.appointment ? block?.day ?? null : null), time: task.appointment ? block?.start ?? null : null, started: task.status === "doing" }; }),
          projects: projects.map((project, index) => ({ ref: `p${index + 1}`, name: project.name })),
          habits: habits.map((habit, index) => habitForModel(habit, `h${index + 1}`, snapshot, today)),
          routines: routines.map((routine, index) => ({ ref: `r${index + 1}`, name: routine.name, steps: routine.habitIds.flatMap((id) => (kept.has(id) ? [] : snapshot.habits[id]?.name ?? [])) })),
          preferences: Object.values(snapshot.memories).filter((memory) => inUse(memory, today)).map((memory) => `${memoryText(memory.id, memory.value).text}${memory.until ? `. ${untilText(memory.until, today)}` : ""}`),
        }, UnderstoodSchema, controller.signal), new Set(refs.keys()));
        if (controller.signal.aborted) return { ok: false, message: "" };
        set({ thinking: false });
        count("aiOk");
        await takeTurn(text, understood, refs, "ai");
        return { ok: true };
      } catch (error) {
        const reason = error instanceof AssistantError ? error.reason : "unavailable";
        // A limit, a code or no connection is not the AI failing.
        if (reason === "unavailable" && !controller.signal.aborted) count("aiFailed");
        if (reason === "locked") set({ mode: "demo", aiCode: get().account.status === "off" ? "missing" : "account" });
        return controller.signal.aborted ? { ok: false, message: "" } : { ok: false, canGoOffline: true, message: `${reason === "locked" && get().account.status !== "off" ? "Para usar la IA hay que volver a entrar en tu cuenta." : WHY_NOT[reason]} Tu texto sigue aquí y el resto de la app funciona igual.` };
      } finally { if (request === controller) { request = null; set({ thinking: false }); } }
    },
    cancel: () => request?.abort(),

    async choose(messageId, option, fromSuggestion = false) {
      const message = get().snapshot.messages[messageId];
      if (!message) return null;
      if (option.effect.do === "go") return option.effect.href;
      if (fromSuggestion) { commit(patchMessage(messageId, { suggestions: [] }), SILENT); return run(option.effect, []); }
      if (message.block?.type !== "choice" || message.block.status !== "open") return null;
      commit(patchMessage(messageId, { block: { ...message.block, status: "done", chosen: option.label }, queue: [], suggestions: [] }), SILENT);
      return run(option.effect, message.queue);
    },
    answerConfirm(messageId, accept, date) {
      const message = get().snapshot.messages[messageId];
      const block = message?.block;
      if (!message || block?.type !== "confirm" || block.status !== "open") return;
      if (!accept) {
        commit(patchMessage(messageId, { block: closed(block, "dismissed"), queue: [] }), SILENT);
        return post("Vale, lo dejo como está.", { queue: message.queue });
      }
      const action = date && (block.action.type === "deadline" || block.action.type === "postpone") ? { ...block.action, date } : date && block.action.type === "plan" ? { ...block.action, day: date } : block.action;
      const problem = problemWith(action, get().snapshot, new Date());
      if (problem) return get().notify(problem);
      const current = versionOf(action, get().snapshot);
      if (current !== block.rev) {
        commit(patchMessage(messageId, { block: { ...block, action, rev: current } }), SILENT);
        return get().notify("Eso ha cambiado mientras tanto. Míralo y confirma otra vez.");
      }
      const result = perform(action, get().snapshot, tools());
      const changeId = commit(mergeChanges(result.changes, patchMessage(messageId, { block: closed({ ...block, action }, "done"), queue: [] })), { ...result, actor: "assistant" });
      post("Hecho.", { changeId, queue: message.queue, taskId: "taskId" in action ? action.taskId : null });
    },
    updateReview(messageId, items) {
      const block = get().snapshot.messages[messageId]?.block;
      if (block?.type === "review" && block.status === "open") commit(patchMessage(messageId, { block: { ...block, items } }), SILENT);
    },
    saveReview(messageId) {
      const message = get().snapshot.messages[messageId];
      const block = message?.block;
      if (!message || block?.type !== "review" || block.status !== "open") return;
      const drafts = block.items.filter((item) => item.title.trim());
      const action: Action = { type: "create", drafts, reviewed: true };
      const problem = problemWith(action, get().snapshot, new Date());
      if (problem) return get().notify(problem);
      const result = perform(action, get().snapshot, tools());
      // Saving and closing the list are one change, so undoing it brings the list back.
      const id = uid();
      commit(mergeChanges(result.changes, { events: event("organized", null) }, patchMessage(messageId, { block: { ...block, items: drafts, status: "done" }, queue: [] })), { ...result, id, actor: "assistant" });
      count("listSaved");
      const actionable = drafts.some((draft) => draft.type === "task");
      post(actionable ? "Guardado. De todo eso, ahora solo esto:" : "Guardado.", { changeId: id, block: actionable && !message.queue.length ? nextBlock() : null, queue: message.queue, suggestions: offerArea(drafts.map((draft) => draft.id)) });
    },
    dismissReview(messageId) {
      const message = get().snapshot.messages[messageId];
      if (message?.block?.type !== "review") return;
      count("listLeft");
      commit(patchMessage(messageId, { block: closed(message.block, "dismissed"), queue: [] }), { summary: "Descartaste una lista sin guardar", why: "Lo pediste tú.", toast: "Lista descartada." });
      if (message.queue.length) post("", { queue: message.queue });
    },
    discuss: (taskId, about) => withTask(taskId, (task) => {
      if (about === "obstacle") { const { text, block } = resolveIntent("obstacle", taskId, { date: null }, context()); return post(text, { block, taskId }); }
      post(`¿Qué hacemos con «${task.title}»?`, { taskId, block: { type: "choice", status: "open", chosen: null, options: [
        { label: "Dejarla para otro día", effect: { do: "intent", intent: "change_date", taskId, date: null } }, { label: "Dividirla en pasos", effect: { do: "decompose", taskId } },
        { label: "Ya no hace falta", effect: { do: "intent", intent: "archive", taskId, date: null } }, { label: "Hacer otra cosa", effect: { do: "next" } }] } });
    }),
    deleteHistory() {
      const { snapshot, log } = get();
      // The change log keeps copies of edited messages: they go too.
      const entries = log.filter((entry) => entry.before.messages).map((entry) => ({ ...entry, before: { ...entry.before, messages: undefined } }));
      for (const entry of entries) delete entry.before.messages;
      const clean = new Map(entries.map((entry) => [entry.id, entry]));
      const changes: Changes = { messages: Object.fromEntries(Object.keys(snapshot.messages).map((id) => [id, null])) };
      set({ snapshot: { ...snapshot, messages: {} }, log: log.map((entry) => clean.get(entry.id) ?? entry) });
      void persist(changes, entries, snapshot).then((ok) => { if (ok) get().notify("Conversación borrada. Tus tareas siguen igual."); });
    },
    split: (taskId) => splitTask(taskId, false),
  };
}
