import type { ChangeEntry } from "./changes";
import type { Block, DraftItem, Effect, Message, Option, Project, ScheduledBlock, Task } from "./types";

/* From database version 2 (phases 1 and 2) to version 3. Records are read as they were, so types are loose here. */
type Old = Record<string, unknown> & { id: string; rev: string };

export function upgradeTask(old: Old): { task: Task; block: ScheduledBlock | null } {
  if (Array.isArray(old.dependsOn)) return { task: old as unknown as Task, block: null };
  const { time, dependsOn, priority, status, ...rest } = old as Old & { time: string | null; dependsOn: { taskId: string; confirmed: boolean } | null; priority: 1 | 2 | 3; status: "open" | "done" | "archived" };
  const steps = (rest.microactions ?? []) as Task["microactions"];
  const day = rest.deadline as string | null;
  const appointment = !!time && !!day;
  const task = {
    description: "", tags: [], notes: "", repeat: null, deadlineConfirmed: false, estimateMin: 20, ...rest, microactions: steps,
    // 2 was the default value: nobody chose it.
    priority: priority === 1 || priority === 3 ? priority : null, prioritySource: priority === 1 || priority === 3 ? "user" : null,
    status: status === "open" || status === undefined ? (steps.some((step) => step.doneAt) ? "doing" : "todo") : status,
    dependsOn: dependsOn ? [dependsOn] : [], appointment,
    ...(appointment ? { deadline: null, deadlineConfirmed: false } : {}),
  } as unknown as Task;
  const block = appointment ? { id: `${old.id}-cita`, rev: old.rev, createdAt: task.createdAt, example: task.example, taskId: old.id, day: day!, start: time!, minutes: task.estimateMin } : null;
  return { task, block };
}
export function upgradeProject(old: Old, index = 0): Project {
  return { description: "", category: null, shape: (["circle", "square", "triangle", "diamond", "arch", "cross"] as const)[index % 6]!, tone: (["blue", "sage", "cream", "ink"] as const)[index % 4]!, startDate: null, targetDate: null, statusBefore: null, notes: "", completedAt: null, firstSteps: [], ...old } as unknown as Project;
}

function upgradeDraft(draft: DraftItem): DraftItem {
  return draft.dateKind ? draft : { ...draft, priority: draft.priority === 2 ? null : draft.priority, dateKind: draft.time ? "appointment" : "deadline", unclear: false };
}
function upgradeEffect(effect: Effect): Effect {
  return effect.do === "act" && effect.action.type === "create" ? { ...effect, action: { ...effect.action, drafts: effect.action.drafts.map(upgradeDraft) } } : effect;
}
const upgradeOption = (option: Option): Option => ({ ...option, effect: upgradeEffect(option.effect) });
function upgradeBlock(block: Block | null): Block | null {
  if (block?.type === "review") return { ...block, items: block.items.map(upgradeDraft) };
  if (block?.type === "choice") return { ...block, options: block.options.map(upgradeOption) };
  return block;
}
export function upgradeMessage(message: Message): Message {
  return { ...message, block: upgradeBlock(message.block), queue: message.queue.map((item) => ({ ...item, block: upgradeBlock(item.block)! })), suggestions: message.suggestions.map(upgradeOption) };
}

/** The log keeps earlier versions of each record, so undoing must also bring back the new shape. */
export function upgradeEntry(entry: ChangeEntry, appointments: ReadonlySet<string>): ChangeEntry {
  const before = { ...entry.before };
  if (before.tasks) {
    const tasks: NonNullable<ChangeEntry["before"]["tasks"]> = {}, blocks: NonNullable<ChangeEntry["before"]["blocks"]> = {};
    for (const [id, old] of Object.entries(before.tasks)) {
      const next = old && upgradeTask(old as unknown as Old);
      tasks[id] = next ? next.task : null;
      if (next?.block) blocks[next.block.id] = next.block;
      else if (appointments.has(id)) blocks[`${id}-cita`] = null;
    }
    before.tasks = tasks;
    if (Object.keys(blocks).length) before.blocks = blocks;
  }
  if (before.projects) before.projects = Object.fromEntries(Object.entries(before.projects).map(([id, old]) => [id, old && upgradeProject(old as unknown as Old)]));
  if (before.messages) before.messages = Object.fromEntries(Object.entries(before.messages).map(([id, old]) => [id, old && upgradeMessage(old)]));
  return { ...entry, before };
}
