"use client";
import { weekOrder } from "@/domain/dates";
import { useState } from "react";
import { ruleOf, ruleText } from "@/domain/habits";
import type { HabitRule } from "@/domain/types";

const DAYS: [number, string, string][] = [[1, "L", "Lunes"], [2, "M", "Martes"], [3, "X", "Miércoles"], [4, "J", "Jueves"], [5, "V", "Viernes"], [6, "S", "Sábado"], [0, "D", "Domingo"]];
const KINDS: [HabitRule["kind"], string][] = [["weekdays", "Ciertos días de la semana"], ["weekly", "Unas veces por semana, el día que sea"], ["every", "Cada varios días"], ["flexible", "Más o menos cada cierto tiempo"]];

const week = () => weekOrder().map((index) => DAYS.find(([day]) => day === index)!);
export const weekdayNames = () => week().map(([day, , name]) => [day, name] as const);
export function DaysPicker({ days, onChange, label = "Días" }: { days: number[]; onChange: (days: number[]) => void; label?: string }) {
  return <fieldset className="week-picker"><legend className="sr-only">{label}</legend>{week().map(([day, letter, name]) => <label key={day}><input type="checkbox" checked={days.includes(day)} onChange={(event) => onChange(event.target.checked ? [...days, day] : days.filter((item) => item !== day))} /><span aria-hidden="true">{letter}</span><span className="sr-only">{name}</span></label>)}</fieldset>;
}
function Amount({ value, onChange, min = 1, max = 365, ...rest }: { value: number; onChange: (value: number) => void; min?: number; max?: number; "aria-label"?: string }) {
  const [draft, setDraft] = useState(String(value));
  return <input type="number" inputMode="numeric" className="number" {...rest} min={min} max={max} value={draft} onChange={(event) => { setDraft(event.target.value); const next = Math.round(Number(event.target.value)); if (next >= min && next <= max) onChange(next); }} onBlur={() => setDraft(String(value))} />;
}

/** The four ways a habit can come back. Nothing is saved until the parent says so. */
export function RuleFields({ rule, onChange }: { rule: HabitRule; onChange: (rule: HabitRule) => void }) {
  return (
    <div className="rule-fields">
      <label className="select"><span className="sr-only">Con qué frecuencia</span><select value={rule.kind} onChange={(event) => onChange(ruleOf({ ...rule, kind: event.target.value as HabitRule["kind"] }))}>{KINDS.map(([kind, text]) => <option key={kind} value={kind}>{text}</option>)}</select></label>
      {rule.kind === "weekdays" && <DaysPicker days={rule.days} onChange={(days) => onChange({ ...rule, days })} />}
      {rule.kind === "weekly" && <label><Amount value={rule.times} max={7} onChange={(times) => onChange({ ...rule, times })} /> {rule.times === 1 ? "vez" : "veces"} por semana</label>}
      {rule.kind === "every" && <label>Cada <Amount value={rule.every} onChange={(every) => onChange({ ...rule, every })} /> {rule.every === 1 ? "día" : "días desde la última vez"}</label>}
      {rule.kind === "flexible" && <span>Entre <Amount aria-label="Mínimo de días" value={rule.min} onChange={(min) => onChange({ ...rule, min, max: Math.max(min, rule.max) })} /> y <Amount key={rule.max < rule.min ? rule.min : "max"} aria-label="Máximo de días" min={rule.min} value={rule.max} onChange={(max) => onChange({ ...rule, max })} /> días después</span>}
    </div>
  );
}
export function RuleEditor({ rule, onSave }: { rule: HabitRule; onSave: (rule: HabitRule) => void }) {
  const [draft, setDraft] = useState<HabitRule | null>(null);
  if (!draft) return <div className="inline-actions"><strong>{ruleText(rule)}</strong><button type="button" className="text-button" onClick={() => setDraft(rule)}>Cambiar</button></div>;
  return (
    <form className="repeat" onSubmit={(event) => { event.preventDefault(); if (draft.kind !== "weekdays" || draft.days.length) { onSave(draft); setDraft(null); } }}>
      <RuleFields rule={draft} onChange={setDraft} />
      <button type="submit" className="button" disabled={draft.kind === "weekdays" && !draft.days.length}>Guardar</button><button type="button" className="button quiet" onClick={() => setDraft(null)}>Cancelar</button>
    </form>
  );
}
