"use client";
import { clock } from "@/domain/dates";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { readHabit } from "@/ai/habit-words";
import { measureText, ruleOf, ruleText } from "@/domain/habits";
import type { HabitRule } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { RuleFields } from "./RuleEditor";

const COMMON: [string, HabitRule][] = [["Cada día", ruleOf({ kind: "weekdays" })], ["3 veces por semana", ruleOf({ kind: "weekly", times: 3 })], ["Una vez por semana", ruleOf({ kind: "weekly", times: 1 })]];

/** One line. What was understood is shown before saving, and how often is asked, never guessed. */
export function HabitCreate({ autoFocus, start = "" }: { autoFocus?: boolean; start?: string }) {
  const addHabit = useApp((state) => state.addHabit);
  const router = useRouter();
  const [text, setText] = useState(start);
  const [chosen, setChosen] = useState<HabitRule | null>(null);
  const [editing, setEditing] = useState(false);
  const [asked, setAsked] = useState(false);
  const first = useRef<HTMLButtonElement>(null);
  const id = useId();
  const read = readHabit(text), rule = chosen ?? read.rule;
  const reset = () => { setText(""); setChosen(null); setEditing(false); setAsked(false); };
  const submit = () => {
    if (!read.name) return;
    if (!rule) { setAsked(true); requestAnimationFrame(() => first.current?.focus()); return; }
    if (addHabit({ name: read.name, rule, measure: read.measure, time: read.time })) reset();
  };
  return (
    <form className="quick" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <label className="sr-only" htmlFor={id}>Hábito nuevo</label>
      <div className="quick-row"><Plus size={20} aria-hidden /><input id={id} autoFocus={autoFocus} autoComplete="off" placeholder="Leer 3 veces por semana" value={text} maxLength={160} onChange={(event) => { setText(event.target.value); if (!event.target.value) reset(); }} /><button type="submit" className="button" disabled={!read.name}>Crear</button></div>
      {read.name && <div className="habit-read">
        <p role="status">{rule ? <><strong>{read.name}</strong>, {ruleText(rule).toLowerCase()}{read.measure ? `, ${measureText(read.measure)}` : ""}{read.time ? `, hacia las ${clock(read.time)}` : ""}.</> : asked ? "¿Cada cuánto te gustaría?" : "¿Cada cuánto? Puedes escribirlo o elegirlo aquí."} {rule && <button type="button" className="text-button" aria-expanded={editing} onClick={() => { setChosen(rule); setEditing(!editing); }}>Cambiar la frecuencia</button>}</p>
        {!rule && <div className="choices">{COMMON.map(([label, option], index) => <button key={label} ref={index ? undefined : first} type="button" className="button" onClick={() => setChosen(option)}>{label}</button>)}<button type="button" className="button quiet" onClick={() => { setChosen(ruleOf({ kind: "weekly", times: 2 })); setEditing(true); }}>Elegir días, meses…</button></div>}
        {editing && chosen && <RuleFields rule={chosen} onChange={setChosen} />}
        <button type="button" className="text-button" hidden={!rule} onClick={() => { if (!rule) return; const made = addHabit({ name: read.name, rule, measure: read.measure, time: read.time }); if (made) router.push(`/habitos/${made}`); }}>Crear y ver los detalles</button>
      </div>}
    </form>
  );
}
