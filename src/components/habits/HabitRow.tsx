"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { clock, dayOf, relativeDay } from "@/domain/dates";
import { amountOf, historyOf, isDue, logOn, nextDay, pausedOn, planAt, ruleText, weekOf, weekText } from "@/domain/habits";
import type { Habit, Snapshot } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { ProjectMark } from "../ProjectMark";
import { dayText, HabitActions } from "./HabitActions";

/** How often and how the week is going. Nothing about what was not done. */
export function habitFacts(habit: Habit, snapshot: Snapshot, now: Date, more = false): string[] {
  const today = dayOf(now), history = historyOf(snapshot.habitLogs, habit.id), log = logOn(snapshot.habitLogs, habit.id, today);
  const { rule } = planAt(habit, today), week = weekOf(habit, history, today);
  const facts = [ruleText(rule)];
  if (habit.status === "archived") return facts;
  if (pausedOn(habit, today)) { const back = nextDay(habit, history, today); return [...facts, back ? `En pausa hasta ${relativeDay(back, today).replace(/^el /, "el ")}` : "En pausa"]; }
  if (week.done || rule.kind === "weekly") facts.push(weekText(rule.kind === "weekly" ? week : { ...week, target: null }));
  if (log) facts.push(dayText(habit, log).replace("Ese día, no", "Hoy no"));
  if (rule.kind === "flexible" && !log && history.some((item) => item.state === "done") && isDue(habit, history, today)) facts.push("Buen momento");
  if (more && !log && !isDue(habit, history, today)) { const next = nextDay(habit, history, today); if (next) facts.push(rule.kind === "flexible" ? `Buen momento desde ${relativeDay(next, today)}` : `Próxima: ${relativeDay(next, today)}`); }
  if (habit.time && !log) facts.push(`Hacia las ${clock(habit.time)}`);
  return facts;
}

/** Water in the drop: all when it is done, some when a part is. What it means is always said in words too. */
export function Drop({ habit, snapshot, now, size = 22, onClick }: { habit: Habit; snapshot: Snapshot; now: Date; size?: number; onClick?: (event: MouseEvent<HTMLElement>) => void }) {
  const log = logOn(snapshot.habitLogs, habit.id, dayOf(now)), part = log?.target ? amountOf(log) / log.target.target : .5;
  const fill = log?.state === "done" ? 100 : log?.state === "partial" ? Math.round(Math.min(.85, Math.max(.2, part)) * 100) : 0;
  return <span className="drop" data-state={log?.state} style={{ "--fill": `${fill}%` } as CSSProperties} aria-hidden="true" onClick={onClick}>{log?.state === "done" ? <Check size={size} /> : <ProjectMark project={habit} size={size} />}</span>;
}
/** Touching the drop is the same as its button, which is the one that is announced and reached with the keyboard. With several levels there is nothing to guess. */
const pressButton = (event: MouseEvent<HTMLElement>) => event.currentTarget.closest("li")?.querySelector<HTMLElement>(".habit-actions > .habit-button")?.click();

export function HabitRow({ habit, now, more, actions = true, note, children }: { habit: Habit; now: Date; more?: boolean; actions?: boolean; note?: string; children?: ReactNode }) {
  const snapshot = useApp((state) => state.snapshot);
  const facts = [...habitFacts(habit, snapshot, now, more), ...(note ? [note] : [])];
  return (
    <li className="habit-row">
      {actions ? <Drop habit={habit} snapshot={snapshot} now={now} onClick={pressButton} /> : <ProjectMark project={habit} size={22} />}
      <div className="task-text"><Link href={`/habitos/${habit.id}`}>{habit.name}</Link>{habit.example && <small className="tag">Ejemplo</small>}
        <p className="facts">{facts.map((fact) => <span key={fact}>{fact}</span>)}</p></div>
      {actions && <HabitActions habit={habit} now={now} />}
      {children}
    </li>
  );
}
export function HabitList({ habits, now, first = 5, more, drops }: { habits: Habit[]; now: Date; first?: number; more?: boolean; /** Large, one beside another, where there are few. */ drops?: boolean }) {
  const [limit, setLimit] = useState(first);
  return <><ul className={drops ? "habit-list drops" : "habit-list"}>{habits.slice(0, limit).map((habit) => <HabitRow key={habit.id} habit={habit} now={now} more={more} />)}</ul>{habits.length > limit && <button type="button" className="button quiet more" onClick={() => setLimit(limit + 20)}>Ver más</button>}</>;
}
