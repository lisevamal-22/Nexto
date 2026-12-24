"use client";
import { Pause, Play } from "lucide-react";
import { useState } from "react";
import { dayOf } from "@/domain/dates";
import { amountOf, isTreatment, logOn, number, planAt } from "@/domain/habits";
import type { EffortLevel, Habit, HabitInput } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { useTimer } from "../useTimer";
import { LEVEL_TEXT, LEVELS } from "./HabitActions";

/** One habit filling the screen. Whatever is chosen is written, and `onDone` says what it was. */
export function HabitStep({ habit, small = false, onDone, onSkip }: { habit: Habit; small?: boolean; onDone: (what: "done" | "partial" | "skip") => void; /** Leaves it for later without writing anything. */ onSkip?: () => void }) {
  const { logHabit, snapshot } = useApp();
  const timer = useTimer();
  const [draft, setDraft] = useState("");
  const today = dayOf(new Date()), { measure } = planAt(habit, today), log = logOn(snapshot.habitLogs, habit.id, today);
  const timed = measure?.unit === "minutos", left = measure ? Math.max(0, measure.target - amountOf(log)) : 0;
  const save = (input: HabitInput, what: Parameters<typeof onDone>[0]) => { logHabit(habit.id, input); onDone(what); };
  const done = (level: EffortLevel | null = null) => save({ do: "done", level }, "done");
  const add = (amount: number) => save({ do: "add", amount }, amount >= left ? "done" : "partial");
  const typed = Number(draft.replace(",", "."));
  return (
    <>
      {measure && <form className="step-amount" onSubmit={(event) => { event.preventDefault(); if (typed > 0) add(typed); }}>
        {timed ? <div className="timer"><span className="timer-value" role="timer" aria-label="Tiempo">{Math.floor(timer.seconds / 60)}:{String(timer.seconds % 60).padStart(2, "0")}</span><button type="button" className="button" onClick={timer.toggle}>{timer.running ? <><Pause size={18} aria-hidden /> Pausar</> : <><Play size={18} aria-hidden /> {timer.used ? "Continuar" : "Poner el tiempo"}</>}</button></div>
          : <p className="lead">{log && amountOf(log) > 0 ? `Llevas ${number(amountOf(log))} de ${number(measure.target)} ${measure.unit}.` : `Unos ${number(measure.target)} ${measure.unit}, o los que salgan.`}</p>}
        <label>He hecho <input type="number" inputMode="decimal" min={0} step="any" className="number" value={draft} onChange={(event) => setDraft(event.target.value)} /> {measure.unit}</label><button type="submit" className="button" disabled={!(typed > 0)}>Apuntar</button></form>}
      <div className={habit.versions ? "focus-actions step-levels" : "focus-actions"}>
        {habit.versions ? LEVELS.map((level, index) => <button key={level} type="button" className={(small ? index === 0 : index === 2) ? "button primary large" : "button large"} onClick={() => done(level)}><span><small>{LEVEL_TEXT[level]}</small>{habit.versions![level]}</span></button>)
          : <button type="button" className="button primary large" onClick={() => { const minutes = timed ? timer.take() : null; if (minutes) add(minutes); else done(); }}>Hecho</button>}
        {!habit.versions && !measure && !isTreatment(habit.name) && <button type="button" className="button large" onClick={() => save({ do: "partial" }, "partial")}>Un poco</button>}
        {onSkip && <button type="button" className="button quiet" onClick={onSkip}>Saltar</button>}
        {!log && <button type="button" className="button quiet" onClick={() => save({ do: "skip" }, "skip")}>Hoy no</button>}
      </div>
    </>
  );
}
