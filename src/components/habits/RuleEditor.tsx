"use client";
import { weekOrder } from "@/domain/dates";
import { useState } from "react";
import { ruleOf, ruleText } from "@/domain/habits";
import type { HabitRule } from "@/domain/types";

const DAYS: [number, string, string][] = [[1, "L", "Lunes"], [2, "M", "Martes"], [3, "X", "Miércoles"], [4, "J", "Jueves"], [5, "V", "Viernes"], [6, "S", "Sábado"], [0, "D", "Domingo"]];
const KINDS: [HabitRule["kind"], string][] = [["weekly", "Unas veces por semana"], ["weekdays", "Solo ciertos días de la semana"], ["every", "Cada varios días"], ["weeks", "Cada varias semanas"], ["months", "Cada mes o cada varios meses"], ["flexible", "Más o menos cada cierto tiempo"]];
/** Only the rests that fit in a week with that many times. */
const RESTS: [number, string][] = [[1, "Da igual"], [2, "Un día sí y otro no"], [3, "Dos días de descanso"], [4, "Tres días de descanso"]];
const restsFor = (times: number) => RESTS.filter(([gap]) => (times - 1) * gap <= 6);

const week = () => weekOrder().map((index) => DAYS.find(([day]) => day === index)!);
export const weekdayNames = () => week().map(([day, , name]) => [day, name] as const);
export function DaysPicker({ days, onChange, label = "Días" }: { days: number[]; onChange: (days: number[]) => void; label?: string }) {
  return <fieldset className="week-picker"><legend className="sr-only">{label}</legend>{week().map(([day, letter, name]) => <label key={day}><input type="checkbox" checked={days.includes(day)} onChange={(event) => onChange(event.target.checked ? [...days, day] : days.filter((item) => item !== day))} /><span aria-hidden="true">{letter}</span><span className="sr-only">{name}</span></label>)}</fieldset>;
}
function Amount({ value, onChange, min = 1, max = 365, ...rest }: { value: number; onChange: (value: number) => void; min?: number; max?: number; "aria-label"?: string }) {
  const [draft, setDraft] = useState(String(value));
  return <input type="number" inputMode="numeric" className="number" {...rest} min={min} max={max} value={draft} onChange={(event) => { setDraft(event.target.value); const next = Math.round(Number(event.target.value)); if (next >= min && next <= max) onChange(next); }} onBlur={() => setDraft(String(value))} />;
}

/** Changing the way keeps what still makes sense: the chosen days go from one to the other. */
function startWith(kind: HabitRule["kind"], rule: HabitRule): HabitRule {
  const days = rule.kind === "weekdays" ? rule.days : rule.on ?? [], some = days.length > 0 && days.length < 7;
  if (kind === "weekly") return ruleOf({ kind, times: some ? days.length : rule.times, ...(some ? { on: days } : {}) });
  if (kind === "weekdays") return ruleOf({ kind, ...(some ? { days } : {}) });
  if (kind === "weeks") return ruleOf({ kind, every: 2, ...(some ? { on: days.slice(0, 1) } : {}) });
  return ruleOf({ kind, every: kind === "months" ? 1 : 2 });
}
/** Keeps the three parts in agreement: never more days than times, nor a rest that does not fit. */
function weekly(rule: HabitRule, patch: Partial<HabitRule>): HabitRule {
  const { times, on = [], gap = 1 } = { ...rule, ...patch }, days = on.length > times ? on.slice(0, times) : on;
  const rest = restsFor(times).some(([one]) => one === gap) ? gap : 1;
  return ruleOf({ kind: "weekly", times, ...(days.length ? { on: days } : {}), ...(rest > 1 ? { gap: rest } : {}) });
}
/** The ways a habit can come back. Nothing is saved until the parent says so. */
export function RuleFields({ rule, onChange }: { rule: HabitRule; onChange: (rule: HabitRule) => void }) {
  return (
    <div className="rule-fields">
      <label className="select"><span className="sr-only">Con qué frecuencia</span><select value={rule.kind} onChange={(event) => onChange(startWith(event.target.value as HabitRule["kind"], rule))}>{KINDS.map(([kind, text]) => <option key={kind} value={kind}>{text}</option>)}</select></label>
      {rule.kind === "weekdays" && <DaysPicker days={rule.days} onChange={(days) => onChange({ ...rule, days })} />}
      {rule.kind === "weekly" && <>
        <label><Amount key={rule.times} value={rule.times} max={7} onChange={(times) => onChange(weekly(rule, { times }))} /> {rule.times === 1 ? "vez" : "veces"} por semana</label>
        <div className="rule-part"><p>¿Qué días te vienen mejor? <small>Si quieres</small></p><DaysPicker label="Días que te vienen mejor" days={rule.on ?? []} onChange={(on) => onChange(weekly(rule, { on, times: Math.max(rule.times, on.length) }))} /></div>
        {rule.times > 1 && restsFor(rule.times).length > 1 && <label className="rule-part"><span>Entre una vez y la siguiente</span><span className="select"><select value={rule.gap ?? 1} onChange={(event) => onChange(weekly(rule, { gap: Number(event.target.value) }))}>{restsFor(rule.times).map(([gap, text]) => <option key={gap} value={gap}>{text}</option>)}</select></span></label>}
        {(!!rule.on?.length || (rule.gap ?? 1) > 1) && <p className="hint">Si un día no sale, te lo propongo al siguiente. No se acumula.</p>}
      </>}
      {rule.kind === "weeks" && <>
        <label>Una vez cada <Amount value={rule.every} max={26} onChange={(every) => onChange({ ...rule, every })} /> {rule.every === 1 ? "semana" : "semanas"}</label>
        <label className="select"><span className="sr-only">Qué día</span><select value={rule.on?.[0] ?? ""} onChange={(event) => onChange(ruleOf({ kind: "weeks", every: rule.every, ...(event.target.value ? { on: [Number(event.target.value)] } : {}) }))}><option value="">El día que sea</option>{week().map(([day, , name]) => <option key={day} value={day}>Mejor el {name.toLowerCase()}</option>)}</select></label>
      </>}
      {rule.kind === "months" && <>
        <label>Una vez cada <Amount value={rule.every} max={24} onChange={(every) => onChange({ ...rule, every })} /> {rule.every === 1 ? "mes" : "meses"}</label>
        <label className="select"><span className="sr-only">Qué día del mes</span><select value={rule.monthDay ?? ""} onChange={(event) => onChange(ruleOf({ kind: "months", every: rule.every, ...(event.target.value ? { monthDay: Number(event.target.value) } : {}) }))}><option value="">El día que sea</option>{Array.from({ length: 31 }, (_, index) => <option key={index} value={index + 1}>Hacia el día {index + 1}</option>)}</select></label>
      </>}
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
