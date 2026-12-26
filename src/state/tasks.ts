import { askAssistant } from "@/ai/client";
import { SmallerSchema } from "@/ai/contract";
import { buildBlock, buildProject, buildTask, finishTask, halfDone, halfStep, nextMonday, postponeTask, setProjectStatus, stepDone } from "@/domain/actions";
import { pauseHabit } from "@/domain/habit-actions";
import { applyChanges, mergeChanges, type ChangeEntry, type Changes } from "@/domain/changes";
import { addDays, dayOf, instantAt, isDay, isTime, longDay } from "@/domain/dates";
import { allStepsDone, isOpen, taskProgress } from "@/domain/progress";
import { withRelations, wouldLoop } from "@/domain/relations";
import { areaFor } from "@/domain/corrections";
import { currentStep, guessCategory, insertStep, shorterStep, smallerStep } from "@/domain/steps";
import { capitalize } from "@/domain/text";
import type { Task } from "@/domain/types";
import { workDayFrom } from "@/domain/preferences";
import { collectionOf, findItem, itemTitle, preferencesOf } from "./selectors";
import { SILENT, type AppState, type Core } from "./types";

type Tasks = Pick<AppState, "makeSmaller" | "editSteps" | "shortenStep" | "begin" | "completeStep" | "enoughForToday" | "finish" | "postpone" | "postponeUntil" | "archive" | "restore" | "addTask" | "setStatus" | "toggleStep" | "toggleHalf" | "stepToTask" | "addDependency" | "removeDependency" | "deleteForever" | "editTask" | "rename" | "reclassify" | "removeItem" | "applyRescue">;
const STATUS_TEXT = { inbox: "la Bandeja", todo: "pendiente", doing: "en marcha" };
/** Part of a task is told by what was done, when there is something to count. */
const partly = (task: Task) => { const progress = taskProgress(task); return progress?.done ? `Has hecho ${progress.done} de ${progress.total} pasos. Eso también cuenta.` : "Avance apuntado. Eso también cuenta."; };
const addMinutes = (task: Task, minutes: number | null) => (minutes === null ? task.actualMin : (task.actualMin ?? 0) + minutes);

export function tasksSlice({ set, get, uid, tools, base, commit, persist, event, withTask, newTask }: Core): Tasks {
  const nextWeek = (today: string) => workDayFrom(preferencesOf(get().snapshot), nextMonday(today), addDays);
  /** A second tap on the same button is not a second time, not even in a task that repeats and is already waiting for the next one. */
  let finished = { id: "", at: 0 };
  function finish(task: Task, minutes: number | null) {
    if (task.status === "done" || (task.repeat && finished.id === task.id && Math.abs(Date.now() - finished.at) < 700)) return;
    finished = { id: task.id, at: Date.now() };
    commit(finishTask({ ...task, actualMin: addMinutes(task, minutes) }, get().snapshot, tools(), minutes), { summary: `Terminaste «${task.title}»`, why: "La diste por terminada.", toast: task.repeat ? "Hecha. La siguiente ya está en su día." : "Tarea terminada.", moment: "task" });
  }
  return {
    async makeSmaller(taskId) {
      const task = get().snapshot.tasks[taskId];
      if (!task) return;
      if (allStepsDone(task)) return get().notify("Ya has hecho todos los pasos. Puedes darla por terminada.");
      const now = currentStep(task);
      let step = smallerStep(task) ?? (now.minutes >= 4 ? shorterStep(now) : null);
      if (get().mode === "ai" && now.minutes > 1) {
        set({ thinking: true });
        try {
          const answer = await askAssistant({ action: "smaller", task: task.title, step: now.title, minutes: now.minutes }, SmallerSchema);
          if (answer.title.trim() && answer.minutes >= 1 && answer.minutes < now.minutes) step = { title: answer.title.trim(), minutes: answer.minutes };
        } catch { /* The local step is good enough. */ } finally { set({ thinking: false }); }
      }
      const fresh = get().snapshot.tasks[taskId];
      if (!fresh || currentStep(fresh).title !== now.title) return;
      if (!step) return get().notify("Más pequeño ya no sé hacerlo. Con empezar, aunque sea un minuto, vale.");
      commit({ tasks: { [taskId]: insertStep(fresh, step, uid()) } }, { actor: "assistant", summary: `Hice más pequeño el primer paso de «${fresh.title}»`, why: "Me pediste algo más fácil de empezar.", toast: `Ahora son ${step.minutes} min.` });
    },
    editSteps: (taskId, microactions, summary) => withTask(taskId, (task) => { commit({ tasks: { [taskId]: { ...task, microactions } } }, { summary: `${summary} en «${task.title}»`, why: "Lo cambiaste tú." }); }),
    shortenStep: (taskId, stepId) => withTask(taskId, (task) => {
      const index = task.microactions.findIndex((micro) => micro.id === stepId);
      const step = task.microactions[index] && shorterStep(task.microactions[index]);
      if (!step) return get().notify("Este paso ya es lo más pequeño que sé hacerlo.");
      commit({ tasks: { [taskId]: { ...task, microactions: task.microactions.toSpliced(index, 0, { id: uid(), ...step, doneAt: null, pieceOf: task.microactions[index]!.pieceOf ?? stepId }) } } }, { actor: "assistant", summary: `Añadí un paso más corto en «${task.title}»`, why: "Me pediste algo más fácil.", toast: `Añadido un paso de ${step.minutes} min.` });
    }),

    begin: (taskId) => withTask(taskId, (task) => { commit({ tasks: { [taskId]: { ...task, status: "doing" } }, events: event("started", task) }, SILENT); set({ rejections: 0, situation: { lastTaskId: taskId } }); }),
    completeStep: (taskId, minutes) => withTask(taskId, (task) => {
      const { microId, title } = currentStep(task);
      if (!microId) return finish(task, minutes);
      commit(stepDone(task, microId, minutes, tools()), { summary: `Hiciste «${title}»`, why: "Marcaste el paso como hecho.", toast: "Paso apuntado.", moment: "step" });
    }),
    enoughForToday: (taskId, minutes) => withTask(taskId, (task) => {
      commit({ tasks: { [taskId]: { ...task, ...halfDone(task), actualMin: addMinutes(task, minutes), postponedUntil: instantAt(addDays(dayOf(new Date()), 1), 6) } }, events: event("partial", task, minutes, halfStep(task)) }, { summary: `Avanzaste en «${task.title}»`, why: "Dijiste que con eso te valía por hoy.", toast: partly(task), moment: "partial" });
    }),
    finish: (taskId) => withTask(taskId, (task) => finish(task, null)),
    postpone: (taskId, delay) => withTask(taskId, (task) => {
      const today = dayOf(new Date());
      const until = delay === "later" ? new Date(Date.now() + 3 * 3_600_000).toISOString() : instantAt(delay === "tomorrow" ? addDays(today, 1) : nextWeek(today), 6);
      const label = { later: "Te lo vuelvo a proponer en unas horas.", tomorrow: "Lo dejamos para mañana.", week: "Lo dejamos para la semana que viene." }[delay];
      commit(postponeTask(task, until, get().snapshot, tools()), { summary: `Dejaste «${task.title}» para más adelante`, why: "Elegiste «Ahora no». La fecha límite no cambia.", toast: label });
    }),
    postponeUntil: (taskId, day) => withTask(taskId, (task) => {
      if (!day) return void commit({ tasks: { [taskId]: { ...task, postponedUntil: null } } }, { summary: `«${task.title}» vuelve a estar a mano`, why: "Lo cambiaste tú.", toast: "Ya está a mano otra vez." });
      if (!isDay(day) || day <= dayOf(new Date())) return get().notify("Elige un día a partir de mañana.");
      commit(postponeTask(task, instantAt(day, 6), get().snapshot, tools()), { summary: `Dejaste «${task.title}» para más adelante`, why: "Elegiste el día. La fecha límite no cambia.", toast: `No la verás hasta el ${longDay(day)}.` });
    }),
    archive: (taskId) => withTask(taskId, (task) => {
      if (task.status === "archived") return;
      commit({ tasks: { [taskId]: { ...task, status: "archived" } }, events: event("archived", task) }, { summary: `Archivaste «${task.title}»`, why: "La descartaste. Puedes recuperarla en Tareas.", toast: "Archivada. Puedes recuperarla en Tareas." });
    }),
    restore: (taskId) => withTask(taskId, (task) => { commit({ tasks: { [taskId]: { ...task, status: task.microactions.some((step) => step.doneAt || step.half) ? "doing" : "todo", completedAt: null, postponedUntil: null } } }, { summary: `Recuperaste «${task.title}»`, why: "La trajiste de vuelta.", toast: "Recuperada." }); }),

    addTask({ title, deadline = null, plan = null, appointment = false, projectId = null, inbox = false }) {
      const text = capitalize(title.replace(/\s+/g, " ").trim()).slice(0, 200);
      if (!text) return null;
      if ((deadline && !isDay(deadline)) || (plan && (!isDay(plan.day) || (plan.start !== null && !isTime(plan.start))))) { get().notify("Falta el día."); return null; }
      const { snapshot } = get();
      const guessed = areaFor(text, guessCategory(text), snapshot.memories), category = projectId ? snapshot.projects[projectId]?.category ?? guessed : guessed;
      const task = buildTask(text, category, { deadline, deadlineConfirmed: !!deadline, appointment: appointment && !!plan, projectId, status: inbox ? "inbox" : "todo", ...(appointment ? { microactions: [] } : {}) }, tools());
      const block = plan ? buildBlock(task.id, plan.day, plan.start, Math.min(task.estimateMin, 120), tools()) : null;
      commit({ tasks: { [task.id]: task }, ...(block ? { blocks: { [block.id]: block } } : {}), events: event("captured", null) }, { summary: `Creaste «${text}»`, why: "La escribiste tú.", toast: "Guardada." });
      return task.id;
    },
    setStatus: (taskId, status) => withTask(taskId, (task) => {
      if (task.status === status) return;
      commit({ tasks: { [taskId]: { ...task, status, completedAt: null } }, ...(status === "doing" ? { events: event("started", task) } : {}) }, { summary: `«${task.title}» pasó a ${STATUS_TEXT[status]}`, why: "Lo cambiaste tú." });
    }),
    toggleStep: (taskId, stepId) => withTask(taskId, (task) => {
      const step = task.microactions.find((item) => item.id === stepId);
      if (!step) return;
      if (step.doneAt) return void commit({ tasks: { [taskId]: { ...task, microactions: task.microactions.map((item) => (item === step ? { ...item, doneAt: null } : item)) } } }, { summary: `«${step.title}» vuelve a estar pendiente`, why: "Lo cambiaste tú." });
      commit(stepDone(task, stepId, null, tools()), { summary: `Hiciste «${step.title}»`, why: "Marcaste el paso como hecho.", toast: "Paso apuntado.", moment: "step" });
    }),
    toggleHalf: (taskId, stepId) => withTask(taskId, (task) => {
      const step = task.microactions.find((item) => item.id === stepId);
      if (!step || step.doneAt) return;
      commit({ tasks: { [taskId]: { ...task, status: step.half ? task.status : "doing", microactions: task.microactions.map((item) => (item === step ? { ...item, half: !step.half } : item)) } }, ...(step.half ? {} : { events: event("partial", task, null, step.id) }) }, { summary: step.half ? `Quitaste «a medias» de «${step.title}»` : `Dejaste «${step.title}» a medias`, why: "Lo marcaste tú." });
    }),
    stepToTask: (taskId, stepId) => withTask(taskId, (task) => {
      const step = task.microactions.find((item) => item.id === stepId);
      if (!step) return;
      const fresh = buildTask(step.title, task.category, { projectId: task.projectId, estimateMin: Math.max(1, step.minutes), energy: step.effort ?? task.energy, notes: step.note ?? "", microactions: [], example: task.example }, tools());
      commit({ tasks: { [taskId]: { ...task, microactions: task.microactions.filter((item) => item.id !== stepId && item.pieceOf !== stepId) }, [fresh.id]: fresh } }, { summary: `«${step.title}» es ahora una tarea aparte`, why: "La separaste tú.", toast: "Ahora es una tarea aparte." });
    }),
    addDependency: (taskId, onId) => withTask(taskId, (task) => {
      const other = get().snapshot.tasks[onId];
      if (!other || wouldLoop(get().snapshot.tasks, taskId, onId)) return get().notify("Se esperarían la una a la otra, así que no lo cambio.");
      commit({ tasks: { [taskId]: { ...task, dependsOn: [...task.dependsOn.filter((link) => link.taskId !== onId), { taskId: onId, confirmed: true }] } } }, { summary: `«${task.title}» va después de «${other.title}»`, why: "Lo decidiste tú." });
    }),
    removeDependency: (taskId, onId) => withTask(taskId, (task) => { commit({ tasks: { [taskId]: { ...task, dependsOn: task.dependsOn.filter((link) => link.taskId !== onId) } } }, { summary: `«${task.title}» ya no espera a otra`, why: "Lo cambiaste tú." }); }),
    deleteForever(itemId) {
      const { snapshot, log } = get();
      const title = snapshot.tasks[itemId]?.title ?? (snapshot.projects[itemId] ?? snapshot.habits[itemId] ?? snapshot.routines[itemId])?.name ?? "";
      const name = snapshot.tasks[itemId]?.status === "archived" ? "tasks" : (["projects", "habits", "routines"] as const).find((key) => snapshot[key][itemId]?.status === "archived");
      if (!name) return;
      const changes = withRelations(snapshot, { [name]: { [itemId]: null } });
      const written = applyChanges(snapshot, changes, { id: uid(), at: "", actor: "user", summary: "", why: "" });
      // Earlier copies in the change log go too, so nothing of it is left.
      const entries: ChangeEntry[] = [];
      const cleanLog = log.map((entry) => {
        const kept = { ...entry.before }; let touched = false;
        if (kept[name] && itemId in kept[name]) { kept[name] = Object.fromEntries(Object.entries(kept[name]).filter(([id]) => id !== itemId)); touched = true; }
        if (kept.blocks) { const blocks = Object.entries(kept.blocks).filter(([id, block]) => (block ?? snapshot.blocks[id])?.taskId !== itemId && (block ?? snapshot.blocks[id])?.habitId !== itemId); if (blocks.length !== Object.keys(kept.blocks).length) { kept.blocks = Object.fromEntries(blocks); touched = true; } }
        if (name === "habits" || name === "routines") for (const key of ["habitLogs", "routineLogs", "rewards"] as const) {
          const records = Object.entries(kept[key] ?? {}), rest = records.filter(([id]) => !id.includes(itemId));
          if (rest.length !== records.length) { (kept as Record<string, unknown>)[key] = Object.fromEntries(rest); touched = true; }
        }
        if (!touched && !entry.summary.includes(`«${title}»`)) return entry;
        const next = { ...entry, before: kept, summary: "Un cambio relacionado con algo que ya has eliminado", why: "", undone: entry.undone || touched };
        entries.push(next);
        return next;
      });
      set({ snapshot: written.snapshot, log: cleanLog });
      void persist(written.written, entries, snapshot).then((ok) => { if (ok) get().notify(name === "tasks" || name === "routines" ? "Eliminada para siempre." : "Eliminado para siempre."); });
    },
    editTask: (taskId, patch, summary) => withTask(taskId, (task) => { commit({ tasks: { [taskId]: { ...task, ...patch } } }, { summary: `${summary} en «${task.title}»`, why: "Lo cambiaste tú." }); }),

    rename(itemId, value) {
      const item = findItem(get().snapshot, itemId);
      const title = value.replace(/\s+/g, " ").trim().slice(0, item?.type === "task" || item?.type === "project" ? 200 : 2000);
      if (!item || !title || title === itemTitle(item)) return;
      const changes: Changes = item.type === "task" ? { tasks: { [itemId]: { ...item.record, title } } } : item.type === "project" ? { projects: { [itemId]: { ...item.record, name: title } } } : { notes: { [itemId]: { ...item.record, text: title } } };
      commit(changes, { summary: `Cambiaste el texto a «${title}»`, why: "Lo editaste tú." });
    },
    reclassify(itemId, type) {
      const item = findItem(get().snapshot, itemId);
      if (!item || item.type === type) return;
      const title = itemTitle(item);
      const shared = { id: itemId, createdAt: item.record.createdAt, example: item.record.example };
      const from = collectionOf(item.type), to = collectionOf(type);
      const firstStep = item.type === "intention" ? item.record.firstStep : null;
      const record = type === "task" ? newTask(capitalize(title), { ...shared, ...(firstStep ? { microactions: [{ id: uid(), title: firstStep, minutes: 3, doneAt: null }] } : {}) })
        : type === "project" ? buildProject(title, { ...shared, status: "proposed", firstSteps: ["Escribir qué tendría que pasar para darlo por hecho", "Apuntar los tres primeros pasos"] }, get().snapshot, tools())
        : { ...base(), ...shared, kind: type, text: title, firstStep: null };
      const changes = (from === to ? { [to]: { [itemId]: record } } : { [from]: { [itemId]: null }, [to]: { [itemId]: record } }) as Changes;
      commit(changes, { summary: `Cambiaste el tipo de «${title}»`, why: "Lo reclasificaste tú.", toast: "Cambiado." });
    },
    removeItem(itemId) {
      const item = findItem(get().snapshot, itemId);
      if (!item) return;
      // Tasks and projects are archived. Only loose notes really go, and undo brings them back.
      const at = new Date().toISOString();
      const changes: Changes = item.type === "task" ? { tasks: { [itemId]: { ...item.record, status: "archived" } } } : item.type === "project" ? { projects: { [itemId]: setProjectStatus(item.record, "archived", at) } } : { notes: { [itemId]: null } };
      commit(changes, { summary: `Quitaste «${itemTitle(item)}»`, why: "Lo quitaste tú.", toast: item.type === "task" || item.type === "project" ? "Quitado. Queda en el archivo." : "Quitado." });
    },

    applyRescue(decisions, resting = []) {
      const { snapshot } = get();
      const today = dayOf(new Date());
      const changes: Changes[] = [];
      const count = { later: 0, smaller: 0, drop: 0, date: 0, rest: 0 };
      for (const id of resting) if (snapshot.habits[id]) { count.rest++; changes.push(pauseHabit(snapshot.habits[id], addDays(today, 7), today)); }
      for (const [id, decision] of Object.entries(decisions)) {
        const task = snapshot.tasks[id];
        if (!task || !isOpen(task)) continue;
        const step = decision === "smaller" ? smallerStep(task) ?? shorterStep(currentStep(task)) : null;
        const day = decision.startsWith("date:") ? decision.slice(5) : null;
        if (decision === "later") { count.later++; changes.push(postponeTask(task, instantAt(nextWeek(today), 6), snapshot, tools())); }
        else if (decision === "drop") { count.drop++; changes.push({ tasks: { [id]: { ...task, status: "archived" } }, events: event("archived", task) }); }
        else if (isDay(day)) { count.date++; changes.push({ tasks: { [id]: { ...task, deadline: day, deadlineConfirmed: true } } }); }
        else if (step) { count.smaller++; changes.push({ tasks: { [id]: insertStep(task, step, uid()) } }); }
      }
      const words = [count.later && `${count.later} para más adelante`, count.smaller && `${count.smaller} más pequeñas`, count.date && `${count.date} con otra fecha`, count.drop && `${count.drop} archivadas`, count.rest && `${count.rest} ${count.rest === 1 ? "hábito descansa" : "hábitos descansan"} una semana`].filter(Boolean).join(", ");
      if (changes.length) commit(mergeChanges(...changes, { events: event("adapted", null) }), { summary: `Repasaste lo pendiente: ${words}`, why: "Lo decidiste en el repaso.", toast: "Hecho. Todo se puede deshacer." });
      set((state) => ({ rejections: 0, situation: { ...state.situation, obstacle: "motivation" } }));
    },
  };
}
