"use client";
import { Plus, X } from "lucide-react";
import { useId, useState } from "react";
import { dateKind, readWhen } from "@/ai/local-parser";
import { clock, dayOf, relativeDay } from "@/domain/dates";
import type { DateKind } from "@/domain/types";
import { useApp } from "@/state/app-store";

interface Props { label?: string; projectId?: string | null; inbox?: boolean; /** Where it goes when the text names no date. */ plan?: { day: string; start: string | null } | null; onAdded?: () => void; autoFocus?: boolean }

/** A title and Enter. Dates are read from the text, shown before saving, and can be turned down. */
export function QuickAdd({ label = "Tarea nueva", projectId = null, inbox = false, plan = null, onAdded, autoFocus }: Props) {
  const addTask = useApp((state) => state.addTask);
  const [text, setText] = useState("");
  const [literal, setLiteral] = useState(false);
  const [chosen, setChosen] = useState<DateKind | null>(null);
  const id = useId();
  const today = dayOf(new Date());
  const when = readWhen(text, today);
  const read = !literal && when.day && when.rest ? { day: when.day, start: when.time } : null;
  const kind = chosen ?? (read ? dateKind(text, when.rest, read.start) : null);
  const reset = () => { setText(""); setLiteral(false); setChosen(null); };
  const submit = () => {
    const placed = read ? (kind === "deadline" ? null : read) : plan;
    const added = addTask({ title: read ? when.rest : text, deadline: read && kind === "deadline" ? read.day : null, plan: placed, appointment: !!read && kind === "appointment", projectId, inbox: inbox && !read });
    if (added) { reset(); onAdded?.(); }
  };
  return (
    <form className="quick" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <label className="sr-only" htmlFor={id}>{label}</label>
      <div className="quick-row"><Plus size={20} aria-hidden /><input id={id} autoFocus={autoFocus} autoComplete="off" placeholder={label} value={text} maxLength={200} onChange={(event) => { setText(event.target.value); if (!event.target.value) reset(); }} /><button type="submit" className="button" disabled={!text.trim()}>Añadir</button></div>
      <div className="quick-read" role="status">{read && <>
        <span>{kind === "deadline" ? "Fecha límite" : kind === "appointment" ? "Cita" : "Lo harás"}: {relativeDay(read.day, today)}{read.start && kind !== "deadline" ? ` a las ${clock(read.start)}` : ""}</span>
        <button type="button" className="text-button" onClick={() => setChosen(kind === "deadline" ? "plan" : "deadline")}>{kind === "deadline" ? "Lo haré ese día" : "Es la fecha límite"}</button>
        <button type="button" className="button quiet icon-only" aria-label="Quitar la fecha" onClick={() => setLiteral(true)}><X size={18} aria-hidden /></button></>}</div>
    </form>
  );
}
