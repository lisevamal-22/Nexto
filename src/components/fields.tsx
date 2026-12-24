"use client";
import { useEffect, useState } from "react";

/** A date that is saved once it is whole. Typing a year goes through values like 0002, which are not one. */
export function DateField({ value, onChange, min, ...rest }: { value: string | null; onChange: (value: string | null) => void; min?: string; id?: string; "aria-label"?: string }) {
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => setDraft(value ?? ""), [value]);
  return <input type="date" {...rest} min={min} value={draft} onChange={(event) => { const next = event.target.value; setDraft(next); if (!next || next >= "2000") onChange(next || null); }} />;
}

/** Text that saves alone when leaving it. Escape brings back what there was. */
export function TextField({ value, onSave, multiline = false, required = false, ...rest }: { value: string; onSave: (value: string) => void; multiline?: boolean; required?: boolean; id?: string; placeholder?: string; className?: string; maxLength?: number; "aria-label"?: string }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const save = () => { const next = multiline ? draft.trimEnd() : draft.replace(/\s+/g, " ").trim(); if (required && !next) return setDraft(value); if (next !== value) onSave(next); };
  return <textarea rows={multiline ? 3 : 1} {...rest} value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={save}
    onKeyDown={(event) => { if (event.key === "Escape") setDraft(value); if (event.key === "Enter" && !multiline) { event.preventDefault(); event.currentTarget.blur(); } }} />;
}

export function NumberField({ value, onSave, min = 1, max = 6000, ...rest }: { value: number | null; onSave: (value: number | null) => void; min?: number; max?: number; id?: string; "aria-label"?: string }) {
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  useEffect(() => setDraft(value === null ? "" : String(value)), [value]);
  const save = () => { const next = draft === "" ? null : Math.min(max, Math.max(min, Math.round(Number(draft)))); if (next !== value) onSave(next); setDraft(next === null ? "" : String(next)); };
  return <input type="number" inputMode="numeric" className="number" {...rest} min={min} max={max} value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={save} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />;
}
