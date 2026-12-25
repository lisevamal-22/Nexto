import { askAssistant } from "@/ai/client";
import { normalizeSteps, StepsSchema } from "@/ai/contract";
import { buildBlock, perform } from "@/domain/actions";
import type { Moment } from "@/domain/companion";
import { mergeChanges, type Changes } from "@/domain/changes";
import { clock, addDays, dayOf, isDay, isTime, longDay, relativeDay } from "@/domain/dates";
import { buildHabit, buildRoutine, changeRoutineHabits, closeRoutine, countForYesterday, pauseHabit, recordHabit, ruleFromRepeat } from "@/domain/habit-actions";
import { fitsRhythm, isSmallHours, isTreatment, measureText, planAt, resumed, routineDay, ruleOf, ruleText, withPlan } from "@/domain/habits";
import { decomposeLocally } from "@/domain/steps";
import { lowerFirst, plain } from "@/domain/text";
import type { Habit, HabitInput, Routine, StepDraft, Versions } from "@/domain/types";
import type { AppState, Core, Meta } from "./types";

type Habits = Pick<AppState, "addHabit" | "logHabit" | "countForYesterday" | "editHabit" | "setHabitPlan" | "setVersions" | "suggestVersions" | "pauseHabit" | "resumeHabit" | "archiveHabit" | "restoreHabit" | "reserveHabit" | "taskToHabit" | "addRoutine" | "editRoutine" | "setRoutineHabits" | "addRoutineStep" | "setRoutineDays" | "finishRoutine">;

export const sampleVersions = (name: string): Versions | null => fromSteps(decomposeLocally(name));
function fromSteps(steps: StepDraft[]): Versions | null {
  const of = (level: StepDraft["level"]) => steps.find((step) => step.level === level)?.title;
  const min = of("min"), mid = of("mid"), full = of("full");
  return min && mid && full ? { min, mid, full } : null;
}

export function habitsSlice({ set, get, tools, commit, event }: Core): Habits {
  const today = () => dayOf(new Date());
  function withHabit(id: string, action: (habit: Habit) => void) { const habit = get().snapshot.habits[id]; if (habit) action(habit); }
  function withRoutine(id: string, action: (routine: Routine) => void) { const routine = get().snapshot.routines[id]; if (routine) action(routine); }
  const save = (habit: Habit, summary: string, toast?: string, events?: Changes["events"]) => { commit({ habits: { [habit.id]: habit }, ...(events ? { events } : {}) }, { summary, why: "Lo cambiaste tú.", toast }); };

  function saveRecord(changes: Changes | null, text: string, summary: string, moment: Moment | undefined) {
    if (!changes) return;
    commit(changes, { summary, why: "Lo apuntaste tú.", toast: text, moment });
    set({ rejections: 0 });
  }
  const words = (input: HabitInput, name: string, day: string) => {
    const on = day === today() ? "" : ` ${relativeDay(day, today())}`;
    switch (input.do) {
      case "clear": return [`Quitado lo de${on || " hoy"}.`, `Quitaste lo apuntado${on} en «${name}»`] as const;
      case "skip": return ["Vale, hoy no.", `Dejaste «${name}» para otro día`] as const;
      case "partial": return ["Eso cuenta. Apuntado a medias.", `Hiciste una parte de «${name}»${on}`] as const;
      case "enough": return ["Hecho por hoy.", `Diste por hecho «${name}»${on}`] as const;
      case "add": return ["Apuntado.", `Avanzaste en «${name}»${on}`] as const;
      default: return [on ? `Apuntado${on}.` : "Hecho.", `Hiciste «${name}»${on}`] as const;
    }
  };

  return {
    addHabit({ name, rule, measure = null, time = null, routineId = null }) {
      const text = name.replace(/\s+/g, " ").trim().slice(0, 120);
      if (!text) return null;
      if ([rule.every, rule.times, rule.min, rule.max].some((times) => !Number.isInteger(times) || times < 1 || times > 365)) { get().notify("Esa frecuencia no puede ser."); return null; }
      const { snapshot } = get();
      const twin = Object.values(snapshot.habits).find((habit) => habit.status === "active" && plain(habit.name) === plain(text));
      if (twin) { get().notify(`«${twin.name}» ya existe, así que no lo repito.`); return twin.id; }
      if (rule.kind === "weekdays" && !rule.days.length) { get().notify("Elige al menos un día."); return null; }
      const habit = buildHabit(text, rule, { measure, time }, snapshot, tools());
      const routine = routineId ? snapshot.routines[routineId] : undefined;
      const changes: Changes = { habits: { [habit.id]: habit } };
      commit(routine ? mergeChanges(changes, changeRoutineHabits(routine, [...routine.habitIds, habit.id], { ...snapshot, habits: { ...snapshot.habits, [habit.id]: habit } }, tools())) : changes, { summary: `Creaste el hábito «${habit.name}»`, why: "Lo escribiste tú.", toast: `Creado: ${lowerFirst(ruleText(rule))}.` });
      return habit.id;
    },
    logHabit: (habitId, input, day = today()) => withHabit(habitId, (habit) => {
      if (!isDay(day)) return get().notify("Falta el día.");
      if (day > today()) return get().notify("Ese día todavía no ha llegado.");
      const [text, summary] = words(input, habit.name, day);
      saveRecord(recordHabit(habit, day, input, get().snapshot, tools()), text, summary, input.do === "clear" ? undefined : input.do === "skip" ? "skipped" : input.do === "partial" ? "partial" : "habit");
    }),
    countForYesterday: (habitId) => withHabit(habitId, (habit) => {
      if (isSmallHours(new Date())) saveRecord(countForYesterday(habit, get().snapshot, tools()), "Cuenta para ayer.", `Hiciste «${habit.name}» ayer`, "habit");
    }),
    editHabit: (habitId, patch, summary) => withHabit(habitId, (habit) => save({ ...habit, ...patch }, `${summary} en «${habit.name}»`)),
    setHabitPlan: (habitId, patch) => withHabit(habitId, (habit) => {
      if (patch.rule?.kind === "weekdays" && !patch.rule.days.length) return get().notify("Elige al menos un día.");
      const plan = { ...planAt(habit, today()), ...patch };
      const next = withPlan(habit, patch, today());
      const own = patch.rule && fitsRhythm(habit, get().snapshot, patch.rule, today()) ? event("own_rhythm", null) : undefined;
      save(patch.measure ? { ...next, versions: null } : next, `Cambiaste «${habit.name}»: ${lowerFirst(patch.rule ? ruleText(plan.rule) : plan.measure ? measureText(plan.measure) : "sí o no")}`, "Desde hoy. Lo anterior no cambia.", own);
    }),
    setVersions: (habitId, versions) => withHabit(habitId, (habit) => {
      save({ ...(versions && planAt(habit, today()).measure ? withPlan(habit, { measure: null }, today()) : habit), versions }, versions ? `Cambiaste las versiones de «${habit.name}»` : `«${habit.name}» ya no tiene versiones`);
    }),
    async suggestVersions(habitId) {
      const habit = get().snapshot.habits[habitId];
      if (!habit || isTreatment(habit.name)) return null;
      let versions = sampleVersions(habit.name);
      if (get().mode === "ai") {
        set({ thinking: true });
        try { versions = fromSteps(normalizeSteps((await askAssistant({ action: "decompose", task: habit.name }, StepsSchema)).steps)) ?? versions; }
        catch { get().notify("La IA no responde ahora. Te propongo unas sencillas."); }
        finally { set({ thinking: false }); }
      }
      return versions ?? { min: "Dos minutos y ya", mid: "Un rato corto", full: "Lo que habías pensado" };
    },
    pauseHabit: (habitId, until) => withHabit(habitId, (habit) => {
      if (until !== null && (!isDay(until) || until <= today())) return get().notify("Elige un día a partir de mañana.");
      commit(pauseHabit(habit, until, today()), { summary: `Pusiste «${habit.name}» en pausa`, why: "Lo hecho se conserva.", toast: until ? `En pausa hasta el ${longDay(until)}.` : "En pausa, hasta que tú digas." });
    }),
    resumeHabit: (habitId) => withHabit(habitId, (habit) => save(resumed(habit, today()), `«${habit.name}» vuelve a estar activo`, "Activo otra vez, sin nada pendiente.")),
    archiveHabit: (habitId) => withHabit(habitId, (habit) => save({ ...habit, status: "archived" }, `Archivaste «${habit.name}»`, "Archivado. Su historial se conserva.")),
    restoreHabit: (habitId) => withHabit(habitId, (habit) => save({ ...habit, status: "active" }, `Recuperaste «${habit.name}»`, "Recuperado, sin nada pendiente.")),
    reserveHabit: (habitId, when, blockId = null) => withHabit(habitId, (habit) => {
      if (!isDay(when.day) || (when.start !== null && !isTime(when.start))) return get().notify("Falta el día.");
      const old = blockId ? get().snapshot.blocks[blockId] : undefined;
      const minutes = Math.min(720, Math.max(5, Math.round(when.minutes) || 30));
      const block = old ? { ...old, ...when, minutes } : { ...buildBlock("", when.day, when.start, minutes, tools(), habit.example), taskId: null, habitId };
      const say = `${longDay(when.day)}${when.start ? ` a las ${clock(when.start)}` : ""}`;
      commit({ blocks: { [block.id]: block }, ...(old && old.day !== block.day ? { events: event("replanned", null) } : {}) }, { summary: `Reservaste un rato para «${habit.name}», el ${say}`, why: "Lo planeaste tú.", toast: `Rato reservado: ${say}.` });
    }),
    taskToHabit(taskId) {
      const { snapshot } = get(), task = snapshot.tasks[taskId];
      if (!task?.repeat) return null;
      const result = perform({ type: "habit", name: task.title, rule: ruleFromRepeat(task.repeat), measure: null, taskId }, snapshot, tools());
      commit(result.changes, { summary: `«${task.title}» es ahora un hábito`, why: "Lo decidiste tú.", toast: "Ahora es un hábito, con las veces que ya la hiciste." });
      return Object.keys(result.changes.habits ?? {})[0] ?? null;
    },

    addRoutine({ name, part = null, days }) {
      if (!name.trim()) return null;
      const routine = buildRoutine(name.trim().slice(0, 120), { part, ...(days?.length ? { days } : {}) }, tools());
      commit({ routines: { [routine.id]: routine } }, { summary: `Creaste la rutina «${routine.name}»`, why: "La escribiste tú.", toast: "Rutina creada. Ahora, sus pasos." });
      return routine.id;
    },
    editRoutine: (routineId, patch, summary, toast) => withRoutine(routineId, (routine) => { commit({ routines: { [routineId]: { ...routine, ...patch } } }, { summary: `${summary} en «${routine.name}»`, why: "Lo cambiaste tú.", toast }); }),
    setRoutineHabits: (routineId, habitIds, summary) => withRoutine(routineId, (routine) => { commit(changeRoutineHabits(routine, habitIds, get().snapshot, tools()), { summary: `${summary} en «${routine.name}»`, why: "Lo cambiaste tú. Los días anteriores no cambian." }); }),
    addRoutineStep: (routineId, step) => withRoutine(routineId, (routine) => {
      const { snapshot } = get();
      const known = "id" in step ? snapshot.habits[step.id] : Object.values(snapshot.habits).find((habit) => habit.status === "active" && plain(habit.name) === plain(step.name.trim()));
      if (!known) { if ("name" in step) get().addHabit({ name: step.name, rule: ruleOf({ kind: "weekdays", days: routine.days }), routineId }); return; }
      if (routine.habitIds.includes(known.id)) return get().notify(`«${known.name}» ya está en esta rutina.`);
      const other = Object.values(snapshot.routines).find((item) => item.id !== routineId && item.status !== "archived" && item.habitIds.includes(known.id));
      commit(changeRoutineHabits(routine, [...routine.habitIds, known.id], snapshot, tools()), { summary: `Añadiste «${known.name}» a «${routine.name}»`, why: "Lo cambiaste tú.", toast: other ? `También está en «${other.name}». Con hacerlo una vez, cuenta en las dos.` : "Añadido." });
    }),
    setRoutineDays: (routineId, days, alsoHabits) => withRoutine(routineId, (routine) => {
      if (!days.length) return get().notify("Elige al menos un día.");
      const { snapshot } = get();
      const habits = alsoHabits ? followers(routine, snapshot.habits, today()) : [];
      commit({ routines: { [routineId]: { ...routine, days } }, ...(habits.length ? { habits: Object.fromEntries(habits.map((habit) => [habit.id, withPlan(habit, { rule: ruleOf({ kind: "weekdays", days }) }, today())])) } : {}) }, { summary: `Cambiaste los días de «${routine.name}»`, why: alsoHabits ? "Sus hábitos cambian con ella." : "Sus hábitos siguen como estaban.", toast: "Desde hoy. Lo anterior no cambia." });
    }),
    finishRoutine: (routineId, day = today(), seen = false) => withRoutine(routineId, (routine) => { commit(closeRoutine(routine, day, get().snapshot, tools()), { summary: `Terminaste «${routine.name}» por hoy`, why: "Lo decidiste tú.", ...(seen ? { toast: "Cerrada por hoy." } : partly(routineDay(routine, get().snapshot, day))) }); }),
  };
}
/** Part of a routine is told by what was done. */
const partly = ({ done, total }: { done: number; total: number }): Partial<Meta> => (done > 0 && done < total ? { toast: `Has hecho ${done} de ${total} pasos. Eso también cuenta.`, moment: "partial" } : {});
/** The habits of a routine that share its days, and so may want to change with it. */
export const followers = (routine: Routine, habits: Record<string, Habit>, day: string) => routine.habitIds.flatMap((id) => habits[id] ?? []).filter((habit) => { const { rule } = planAt(habit, day); return rule.kind === "weekdays" && [...rule.days].sort().join() === [...routine.days].sort().join(); });
export const untilDays = (amount: number) => addDays(dayOf(new Date()), amount);
