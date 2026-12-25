import { buildBlock, skipOccurrence } from "@/domain/actions";
import { blocksOf, currentDay, repeatText } from "@/domain/calendar";
import { clock, addDays, dayOf, isDay, isTime, longDay, weekday } from "@/domain/dates";
import type { Repeat, ScheduledBlock, Task } from "@/domain/types";
import type { AppState, Core, When } from "./types";

type Planning = Pick<AppState, "schedule" | "splitBlock" | "moveBlock" | "unschedule" | "setAppointment" | "setRepeat" | "skipOccurrence">;
const tidy = (minutes: number) => Math.min(720, Math.max(5, Math.round(minutes) || 30));

/** The rule that puts the series where this occurrence has been moved. */
function movedRepeat(repeat: Repeat, from: string, to: string): Repeat {
  if (repeat.kind === "weekdays") return { ...repeat, days: [...new Set([...repeat.days.filter((day) => day !== weekday(from)), weekday(to)])] };
  return repeat.kind === "monthly" ? { ...repeat, monthDay: Number(to.slice(8)) } : repeat;
}

export function planningSlice({ get, tools, commit, event, withTask }: Core): Planning {
  const say = (when: Pick<When, "day" | "start">) => `${longDay(when.day)}${when.start ? ` a las ${clock(when.start)}` : ""}`;
  const withBlock = (id: string, action: (block: ScheduledBlock, task: Task) => void) => { const block = get().snapshot.blocks[id]; if (block?.taskId) withTask(block.taskId, (task) => action(block, task)); };
  const unscheduleTask = (blockId: string) => withBlock(blockId, (_, task) => {
      const last = blocksOf(get().snapshot, task.id).length === 1;
      const patch = last && (task.appointment || task.repeat) ? { tasks: { [task.id]: { ...task, appointment: false, repeat: null } } } : {};
      commit({ blocks: { [blockId]: null }, ...patch }, { summary: `Sacaste «${task.title}» del calendario`, why: "La tarea sigue guardada.", toast: "Fuera del calendario. La tarea sigue guardada." });
    });
  return {
    schedule: (taskId, when, blockId = null, scope = "one") => withTask(taskId, (task) => {
      if (!isDay(when.day) || (when.start !== null && !isTime(when.start))) return get().notify("Falta el día.");
      if (task.appointment && !when.start) return get().notify("Una cita necesita una hora.");
      const old = blockId ? get().snapshot.blocks[blockId] : undefined;
      const minutes = tidy(when.minutes);
      const today = dayOf(new Date());
      let repeat = task.repeat;
      let block: ScheduledBlock;
      if (!old) block = buildBlock(taskId, when.day, when.start, minutes, tools(), task.example);
      else if (!repeat) block = { ...old, ...when, minutes };
      else {
        const slot = old.usual ?? { day: currentDay(repeat, old.day, today), start: old.start, minutes: old.minutes };
        if (scope === "all") repeat = movedRepeat(repeat, slot.day, when.day);
        block = { ...old, ...when, minutes, usual: scope === "all" ? null : slot };
      }
      // Planning says when, never by when: the deadline is left alone.
      const settled = task.status === "inbox" || (task.postponedUntil && dayOf(new Date(task.postponedUntil)) > when.day) || repeat !== task.repeat;
      commit({ blocks: { [block.id]: block }, ...(old && old.day !== block.day ? { events: event("replanned", task) } : {}), ...(settled ? { tasks: { [taskId]: { ...task, repeat, status: task.status === "inbox" ? "todo" : task.status, postponedUntil: null } } } : {}) },
        { summary: `${old ? "Moviste" : "Pusiste"} «${task.title}» al ${say(when)}`, why: "Lo planeaste tú. La fecha límite no cambia.", toast: `Apuntada: ${say(when)}.` });
    }),
    splitBlock: (blockId, second) => withBlock(blockId, (block, task) => {
      if (task.repeat || task.appointment || block.minutes < 10 || !isDay(second.day)) return get().notify("Este rato no se puede repartir.");
      const half = Math.ceil(block.minutes / 2 / 5) * 5;
      const other = buildBlock(task.id, second.day, second.start, block.minutes - half || 5, tools(), task.example);
      commit({ blocks: { [blockId]: { ...block, minutes: half }, [other.id]: other } }, { summary: `Repartiste «${task.title}» en dos ratos`, why: "Lo planeaste tú.", toast: `El segundo rato, el ${say(second)}.` });
    }),
    moveBlock(blockId, when) {
      const block = get().snapshot.blocks[blockId];
      if (block?.habitId) get().reserveHabit(block.habitId, { ...when, minutes: block.minutes }, blockId);
      else if (block?.taskId) get().schedule(block.taskId, { ...when, minutes: block.minutes }, blockId);
    },
    unschedule(blockId) {
      const { snapshot } = get(), habit = snapshot.blocks[blockId]?.habitId;
      if (habit) commit({ blocks: { [blockId]: null } }, { summary: `Quitaste un rato de «${snapshot.habits[habit]?.name ?? ""}»`, why: "El hábito sigue igual.", toast: "Rato quitado. El hábito sigue igual." });
      else unscheduleTask(blockId);
    },
    setAppointment: (taskId, appointment) => withTask(taskId, (task) => {
      if (appointment && !blocksOf(get().snapshot, taskId).some((block) => block.start)) return get().notify("Ponle antes un día y una hora.");
      commit({ tasks: { [taskId]: { ...task, appointment } } }, { summary: `«${task.title}» ${appointment ? "es una cita a hora fija" : "ya no es una cita"}`, why: "Lo cambiaste tú." });
    }),
    setRepeat: (taskId, repeat) => withTask(taskId, (task) => {
      if (repeat?.kind === "weekdays" && !repeat.days.length) return get().notify("Elige al menos un día.");
      const today = dayOf(new Date()), planned = blocksOf(get().snapshot, taskId);
      const block = repeat && !planned.length ? buildBlock(taskId, repeat.kind === "every" ? today : currentDay(repeat, addDays(today, -1), today), null, task.estimateMin, tools(), task.example) : null;
      commit({ tasks: { [taskId]: { ...task, repeat } }, ...(block ? { blocks: { [block.id]: block } } : {}) }, { summary: repeat ? `«${task.title}» se repite: ${repeatText(repeat).toLowerCase()}` : `«${task.title}» ya no se repite`, why: "Lo cambiaste tú.", toast: repeat ? repeatText(repeat) + "." : "Ya no se repite. Esta sigue guardada." });
    }),
    skipOccurrence: (taskId) => withTask(taskId, (task) => {
      if (task.repeat) commit(skipOccurrence(task, get().snapshot, tools()), { summary: `Saltaste una vez «${task.title}»`, why: "Lo pediste tú.", toast: "Esta vez no. La siguiente sigue en su día." });
    }),
  };
}
