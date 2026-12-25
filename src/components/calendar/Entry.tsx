"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { addDays, clock, dayOf, duration, longDay, relativeDay } from "@/domain/dates";
import type { Entry } from "@/domain/calendar";
import { repeatText } from "@/domain/calendar";
import { capitalize } from "@/domain/text";
import type { Habit, Task } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { QuickAdd } from "../QuickAdd";
import { useRanking } from "../NextMove";
import { SlotForm } from "../habits/SlotForm";
import { WhenEditor } from "../WhenEditor";

export const KIND = { appointment: "Cita", plan: "Plan", deadline: "Límite", forecast: "Previsto" } as const;
const kindOf = (entry: Entry) => (entry.habit ? "Hábito" : KIND[entry.kind]);

interface Slot { day: string; start: string | null }
const Calendar = createContext<{ show(entry: Entry): void; add(slot: Slot): void }>({ show: () => {}, add: () => {} });
export const useCalendar = () => useContext(Calendar);

/** Holds the two dialogs every view shares: what is in a slot, and what to put in an empty one. */
export function CalendarDialogs({ children }: { children: ReactNode }) {
  const [entry, show] = useState<Entry | null>(null);
  const [slot, add] = useState<Slot | null>(null);
  return <Calendar value={{ show, add }}>{children}{entry && <EntryDialog key={entry.key} entry={entry} onClose={() => show(null)} />}{slot && <AddDialog slot={slot} onClose={() => add(null)} />}</Calendar>;
}

function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const element = dialog.current; const back = document.activeElement; element?.showModal(); return () => { element?.close(); if (back instanceof HTMLElement && back.isConnected) back.focus(); }; }, []);
  return <dialog ref={dialog} className="dialog" aria-label={label} onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}><div>{children}<button type="button" className="button quiet dialog-close" onClick={onClose}>Cerrar</button></div></dialog>;
}

/** One thing in the calendar. Each kind has its own outline and says its name. Dragging is only a shortcut. */
export function EntryButton({ entry, showTime = true }: { entry: Entry; showTime?: boolean }) {
  const { show } = useCalendar();
  const done = !entry.open;
  const movable = !!entry.block && entry.kind !== "forecast" && !done && !entry.task?.repeat;
  return (
    <button type="button" className={`entry entry-${entry.kind}`} data-done={done || undefined} draggable={movable} onDragStart={(event) => { event.dataTransfer.setData("text/nexto-block", entry.block!.id); event.dataTransfer.effectAllowed = "move"; }} onClick={() => show(entry)}>
      <small>{done ? (entry.habit ? "Apuntado" : "Hecho") : kindOf(entry)}{showTime && entry.start ? ` ${clock(entry.start)}` : ""}</small><span>{entry.title}</span>
    </button>
  );
}
/** Drop target for a block. Appointments keep their time and only change day. */
export function useDrop(place: (block: { start: string | null }) => Slot) {
  const { snapshot, moveBlock } = useApp();
  const [over, setOver] = useState(false);
  return {
    "data-over": over || undefined,
    onDragOver(event: React.DragEvent) { if (event.dataTransfer.types.includes("text/nexto-block")) { event.preventDefault(); setOver(true); } },
    onDragLeave() { setOver(false); },
    onDrop(event: React.DragEvent) {
      event.preventDefault(); event.stopPropagation(); setOver(false);
      const block = snapshot.blocks[event.dataTransfer.getData("text/nexto-block")];
      if (block) moveBlock(block.id, place(block));
    },
  };
}

function EntryDialog({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  return entry.habit ? <HabitDialog entry={entry} habit={entry.habit} onClose={onClose} /> : <TaskDialog entry={entry} task={entry.task!} onClose={onClose} />;
}
/** A slot kept for a habit. Removing it never touches the habit. */
function HabitDialog({ entry, habit, onClose }: { entry: Entry; habit: Habit; onClose: () => void }) {
  const app = useApp();
  const today = dayOf(new Date());
  const block = entry.block ? app.snapshot.blocks[entry.block.id] : undefined;
  const [moving, setMoving] = useState(false);
  return (
    <Dialog label={habit.name} onClose={onClose}>
      <p className="dialog-kind">Hábito, {relativeDay(entry.day, today)}{entry.start ? ` a las ${clock(entry.start)}` : ""}, {duration(entry.minutes)}</p>
      <h2>{habit.name}</h2>
      {moving && block ? <SlotForm slot={block} today={today} label="Guardar" onSave={(slot) => { app.reserveHabit(habit.id, slot, block.id); onClose(); }} onCancel={() => setMoving(false)} /> : <div className="choices">
        {entry.open && entry.day <= today && <button type="button" className="button primary" onClick={() => { app.logHabit(habit.id, { do: "done" }, entry.day); onClose(); }}>Hecho</button>}
        {entry.open && <button type="button" className="button" onClick={() => setMoving(true)}>Mover o cambiar</button>}
        {block && <button type="button" className="button" onClick={() => { app.unschedule(block.id); onClose(); }}>Quitar del calendario</button>}
        <Link className="button quiet" href={`/habitos/${habit.id}`}>Abrir el hábito</Link></div>}
    </Dialog>
  );
}
function TaskDialog({ entry, task, onClose }: { entry: Entry; task: Task; onClose: () => void }) {
  const app = useApp();
  const router = useRouter();
  const today = dayOf(new Date());
  const block = entry.block ? app.snapshot.blocks[entry.block.id] : undefined;
  const [moving, setMoving] = useState(false);
  const { open } = entry;
  const then = (action: () => void) => () => { action(); onClose(); };
  return (
    <Dialog label={task.title} onClose={onClose}>
      <p className="dialog-kind">{KIND[entry.kind]}, {relativeDay(entry.day, today)}{entry.start ? ` a las ${clock(entry.start)}` : ""}{entry.minutes ? `, ${duration(entry.minutes)}` : ""}</p>
      <h2>{task.title}</h2>
      {task.repeat && <p className="muted">{repeatText(task.repeat)}{entry.kind === "forecast" ? ". Esta es una previsión: se crea cuando toque." : ""}</p>}
      {moving && block ? <WhenEditor task={task} block={block} onDone={onClose} /> : <div className="choices">
        {open && !task.appointment && entry.kind !== "forecast" && <button type="button" className="button primary" onClick={() => { app.begin(task.id); router.push(`/empezar/${task.id}`); }}>Empezar</button>}
        {open && block && entry.kind !== "forecast" && <button type="button" className="button" onClick={() => setMoving(true)}>Mover o cambiar</button>}
        {open && block && entry.kind === "plan" && !task.repeat && entry.minutes >= 20 && <button type="button" className="button" onClick={then(() => app.splitBlock(block.id, { day: addDays(entry.day < today ? today : entry.day, 1), start: block.start }))}>Repartir en dos días</button>}
        {open && task.repeat && entry.kind !== "forecast" && <button type="button" className="button" onClick={then(() => app.skipOccurrence(task.id))}>Saltar solo esta</button>}
        {open && block && entry.kind !== "forecast" && <button type="button" className="button" onClick={then(() => app.unschedule(block.id))}>{task.repeat ? "Quitar esta y las siguientes" : "Quitar del calendario"}</button>}
        {open && entry.kind !== "forecast" && <button type="button" className="button" onClick={then(() => app.finish(task.id))}>{task.appointment ? "Ya está" : "Terminada"}</button>}
        <Link className="button quiet" href={`/tareas/${task.id}`}>Abrir la tarea</Link></div>}
    </Dialog>
  );
}

function AddDialog({ slot, onClose }: { slot: Slot; onClose: () => void }) {
  const schedule = useApp((state) => state.schedule);
  const ranking = useRanking();
  const { snapshot } = useApp();
  const planned = new Set(Object.values(snapshot.blocks).map((block) => block.taskId));
  const options = ranking.filter(({ task }) => !planned.has(task.id)).slice(0, 6);
  return (
    <Dialog label="Poner algo en el calendario" onClose={onClose}>
      <h2>{capitalize(longDay(slot.day))}{slot.start ? `, ${clock(slot.start)}` : ""}</h2>
      <QuickAdd label="Algo nuevo" plan={slot} onAdded={onClose} autoFocus />
      {options.length > 0 && <><p className="muted">O algo que ya tienes:</p><ul className="pick">{options.map(({ task }) => <li key={task.id}><button type="button" onClick={() => { schedule(task.id, { ...slot, minutes: Math.min(120, task.estimateMin) }); onClose(); }}><span>{task.title}</span><small>{duration(Math.min(120, task.estimateMin))}</small></button></li>)}</ul></>}
    </Dialog>
  );
}
