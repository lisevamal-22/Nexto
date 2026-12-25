"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { dayOf } from "@/domain/dates";
import { amountOf, isSmallHours, levelOf, logOn, number, planAt } from "@/domain/habits";
import type { EffortLevel, Habit } from "@/domain/types";
import { useApp } from "@/state/app-store";

export const LEVEL_TEXT: Record<EffortLevel, string> = { min: "Mínimo", mid: "Intermedio", full: "Completo" };
export const LEVELS = ["min", "mid", "full"] as const;

/** What a day says about a habit, in words. */
export function dayText(habit: Habit, log: ReturnType<typeof logOn>): string {
  if (!log) return "";
  const amount = amountOf(log), level = levelOf(log);
  const measure = log.target ? `${number(amount)} de ${number(log.target.target)} ${log.target.unit}` : amount ? number(amount) : "";
  if (log.state === "skipped") return "Ese día, no";
  if (log.state === "partial") return measure && amount ? measure : "A medias";
  return level && habit.versions ? `Hecho, ${LEVEL_TEXT[level].toLowerCase()}` : amount && log.target ? `Hecho, ${measure}` : "Hecho";
}

/** The one thing to do with a habit today. One tap, whatever way it is done. */
export function HabitActions({ habit, now, full = false }: { habit: Habit; now: Date; /** On its own page there is room for the rest. */ full?: boolean }) {
  const app = useApp();
  const today = dayOf(now);
  const log = logOn(app.snapshot.habitLogs, habit.id, today);
  const { measure } = planAt(habit, today);
  const left = measure ? Math.max(0, Math.round((measure.target - amountOf(log)) * 100) / 100) : 0;
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const done = log?.state === "done";
  const mark = (level: EffortLevel | null = null) => app.logHabit(habit.id, { do: "done", level });
  const add = () => { const amount = Number((draft || String(left)).replace(",", ".")); if (amount > 0 && amount <= 100_000) { app.logHabit(habit.id, { do: "add", amount }); setAdding(false); setDraft(""); } };
  const yesterday = isSmallHours(now) && <button type="button" className="text-button" onClick={() => app.countForYesterday(habit.id)}>Cuenta para ayer</button>;

  if (done || log?.state === "skipped") return (
    <div className="habit-actions">
      <button type="button" className="habit-button" data-state={log.state} aria-pressed="true" aria-label={`${done ? "Hecho" : "Hoy no"}: ${habit.name}. ${dayText(habit, log)}. Tocar para quitarlo`} onClick={() => app.logHabit(habit.id, { do: "clear" })}>{done ? <><Check size={20} aria-hidden /> Hecho</> : "Hoy no"}</button>
      {done && yesterday}
      {done && measure && full && <button type="button" className="button quiet" aria-expanded={adding} onClick={() => setAdding(!adding)}>Añadir más</button>}
      {adding && done && <AddAmount habit={habit} unit={measure?.unit ?? ""} draft={draft} left={null} setDraft={setDraft} onAdd={add} />}
    </div>
  );
  return (
    <div className="habit-actions">
      {!full && <button type="button" className="text-button" aria-label={`Hoy no: ${habit.name}`} onClick={() => app.logHabit(habit.id, { do: "skip" })} hidden={!!log}>Hoy no</button>}
      {habit.versions ? <div className="habit-levels" role="group" aria-label={`Cómo lo has hecho: ${habit.name}`}>{LEVELS.map((level) => <button key={level} type="button" className="habit-button" onClick={() => mark(level)}>{LEVEL_TEXT[level]}</button>)}</div>
        : measure ? <button type="button" className="habit-button" data-state={log?.state} aria-expanded={adding} aria-label={`${log ? "Añadir" : "Apuntar"} ${measure.unit}: ${habit.name}`} onClick={() => setAdding(!adding)}>{log ? "Añadir" : "Apuntar"}</button>
        : <button type="button" className="habit-button" data-state={log?.state} aria-label={`Hecho: ${habit.name}`} onClick={() => mark()}>Hecho</button>}
      {yesterday}
      {log?.state === "partial" && <button type="button" className="text-button" onClick={() => app.logHabit(habit.id, { do: "enough" })}>Con esto me vale por hoy</button>}
      {full && !log && <>{!measure && <button type="button" className="button quiet" onClick={() => app.logHabit(habit.id, { do: "partial" })}>A medias</button>}<button type="button" className="button quiet" onClick={() => app.logHabit(habit.id, { do: "skip" })}>Hoy no</button></>}
      {full && log?.state === "partial" && <button type="button" className="text-button" onClick={() => app.logHabit(habit.id, { do: "clear" })}>Quitar lo de hoy</button>}
      {adding && measure && <AddAmount habit={habit} unit={measure.unit} draft={draft} left={left} setDraft={setDraft} onAdd={add} />}
    </div>
  );
}
function AddAmount({ habit, unit, draft, left, setDraft, onAdd }: { habit: Habit; unit: string; draft: string; left: number | null; setDraft: (value: string) => void; onAdd: () => void }) {
  return (
    <form className="habit-amount" onSubmit={(event) => { event.preventDefault(); onAdd(); }}>
      <label><input autoFocus type="number" inputMode="decimal" step="any" min={0} className="number" aria-label={`Cantidad en ${unit}: ${habit.name}`} placeholder={left ? number(left) : ""} value={draft} onChange={(event) => setDraft(event.target.value)} /> {unit}</label>
      <button type="submit" className="button" disabled={!draft && !left}>{draft || !left ? "Sumar" : "Todo"}</button>
    </form>
  );
}
