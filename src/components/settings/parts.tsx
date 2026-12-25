"use client";
import { useEffect, useId, useState, type ReactNode } from "react";
import { DEFAULT_PREFERENCES } from "@/domain/preferences";
import { keysToReset, SETTINGS, type Section, type SettingId } from "@/domain/settings";
import type { Preferences } from "@/domain/types";
import { preferencesOf, useApp } from "@/state/app-store";

/** The name and the sentence of each setting come from the registry, so they are the same here, in the search and in links. */
export function Setting({ id, children, note }: { id: SettingId; children: ReactNode; note?: ReactNode }) {
  const { title, text } = SETTINGS[id];
  return <section className="setting" id={id} aria-labelledby={`${id}-t`}><h2 id={`${id}-t`}>{title}</h2><p>{text}</p><div className="setting-control">{children}</div>{note && <div className="hint">{note}</div>}</section>;
}
export function Switch({ id, name, note, children }: { id: SettingId; name: BooleanKey; note?: ReactNode; children?: ReactNode }) {
  const { title, text } = SETTINGS[id], on = usePreferences()[name], configure = useApp((state) => state.configure);
  return <section className="setting" id={id}><label className="switch-row"><span><strong>{title}</strong><small>{text}</small></span><input type="checkbox" role="switch" checked={on} onChange={(event) => configure({ [name]: event.target.checked })} /></label>{children && <div className="setting-control">{children}</div>}{note && <p className="hint" role="status">{note}</p>}</section>;
}
type BooleanKey = { [K in keyof Preferences]: Preferences[K] extends boolean ? K : never }[keyof Preferences];
export const usePreferences = () => useApp((state) => preferencesOf(state.snapshot));

export function Check({ name, children }: { name: BooleanKey; children: ReactNode }) {
  const on = usePreferences()[name], configure = useApp((state) => state.configure);
  return <label className="check"><input type="checkbox" checked={on} onChange={(event) => configure({ [name]: event.target.checked })} /> <span>{children}</span></label>;
}
/** A few options, all in view. */
export function Options<K extends keyof Preferences>({ name, options, label }: { name: K; options: readonly (readonly [Preferences[K], ReactNode, ReactNode?])[]; label: string }) {
  const value = usePreferences()[name], configure = useApp((state) => state.configure);
  return <fieldset className={options.some(([, , more]) => more) ? "options options-wide" : "options"}><legend className="sr-only">{label}</legend>{options.map(([option, text, more]) => <label key={String(option)}><input type="radio" name={name} checked={value === option} onChange={() => configure({ [name]: option } as Partial<Preferences>)} /><span><strong>{text}</strong>{more}</span></label>)}</fieldset>;
}
export function Pick<K extends keyof Preferences>({ name, options, label }: { name: K; options: readonly (readonly [Preferences[K], string])[]; label: string }) {
  const value = usePreferences()[name], configure = useApp((state) => state.configure);
  return <span className="select"><select aria-label={label} value={String(value)} onChange={(event) => configure({ [name]: options.find(([option]) => String(option) === event.target.value)![0] } as Partial<Preferences>)}>{options.map(([option, text]) => <option key={String(option)} value={String(option)}>{text}</option>)}</select></span>;
}
/** Two hours that only make sense together. While they do not, it says why and keeps the last ones. */
export function Hours({ start, end, onSave, labels = ["Desde las", "hasta las"], overnight = false }: { start: string; end: string; onSave: (start: string, end: string) => void; labels?: [string, string]; /** From one day to the next. */ overnight?: boolean }) {
  const [draft, setDraft] = useState({ start, end }), note = useId();
  useEffect(() => setDraft({ start, end }), [start, end]);
  const wrong = !draft.start || !draft.end ? "Falta una hora." : overnight ? (draft.start === draft.end ? "Las dos horas son la misma." : "") : draft.start >= draft.end ? "La de terminar tiene que ser después de la de empezar." : "";
  const save = (next: typeof draft) => { setDraft(next); if (next.start && next.end && (overnight ? next.start !== next.end : next.start < next.end)) onSave(next.start, next.end); };
  return <div><div className="hours"><label>{labels[0]} <input type="time" value={draft.start} aria-describedby={wrong ? note : undefined} onChange={(event) => setDraft({ ...draft, start: event.target.value })} onBlur={() => save(draft)} /></label><label>{labels[1]} <input type="time" value={draft.end} aria-describedby={wrong ? note : undefined} onChange={(event) => setDraft({ ...draft, end: event.target.value })} onBlur={() => save(draft)} /></label></div>
    {wrong && <p className="hint" id={note} role="status">{wrong} De momento sigue como estaba.</p>}</div>;
}
export function Time({ label, value, onSave }: { label: string; value: string; onSave: (time: string) => void }) {
  return <label className="hours">{label} <input type="time" defaultValue={value} key={value} onBlur={(event) => { if (event.target.value && event.target.value !== value) onSave(event.target.value); else event.target.value = value; }} /></label>;
}
export function More({ children }: { children: ReactNode }) {
  return <details className="more-settings"><summary>Más opciones</summary><div>{children}</div></details>;
}
/** Opens what the address points to, also inside "Más opciones". */
export function useTarget() {
  useEffect(() => {
    const show = () => {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (!target) return;
      for (let fold = target.closest("details"); fold; fold = fold.parentElement?.closest("details") ?? null) fold.open = true;
      document.querySelectorAll("[data-found]").forEach((old) => old.removeAttribute("data-found"));
      target.setAttribute("data-found", ""); target.scrollIntoView({ block: "center" });
    };
    const timer = setTimeout(show, 60);
    addEventListener("hashchange", show);
    return () => { clearTimeout(timer); removeEventListener("hashchange", show); };
  }, []);
}
export function Reset({ section }: { section: Section }) {
  const configure = useApp((state) => state.configure), preferences = usePreferences(), keys = keysToReset(section);
  if (!keys.length) return null;
  const same = keys.every((key) => JSON.stringify(preferences[key]) === JSON.stringify(DEFAULT_PREFERENCES[key]));
  return <p className="reset">{same ? <span className="muted">Todo está como lo recomiendo.</span> : <button type="button" className="button" onClick={() => configure(Object.fromEntries(keys.map((key) => [key, DEFAULT_PREFERENCES[key]])), "Como lo recomiendo.")}>Volver a lo recomendado</button>}</p>;
}
