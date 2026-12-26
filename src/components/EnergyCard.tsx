"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Mood } from "@/domain/companion";
import { dayOf } from "@/domain/dates";
import { isSensitive } from "@/domain/safety";
import type { Energy, Snapshot } from "@/domain/types";
import { preferencesOf, useApp } from "@/state/app-store";
import { artOf, Axolotl } from "./Axolotl";
import { useCompanion, useWriting } from "./companion/Companion";

const CHOICES: { value: Energy; label: string; hint: string; mood: Mood; view: string }[] = [
  { value: "low", label: "Baja", hint: "Hoy, despacio", mood: "asleep", view: "night" },
  { value: "medium", label: "Media", hint: "Un día normal", mood: "calm", view: "dawn" },
  { value: "high", label: "Alta", hint: "Con ganas", mood: "excited", view: "day" },
];
/** The day it was left unanswered on this device, so it does not insist. An answer is an event, and reaches every device. */
const LATER = "nexto-energy";
const leftFor = (day: string) => { try { return localStorage.getItem(LATER) === day; } catch { return false; } };
/** The last two days are enough to look at: working out the day of every event of years would be slow. */
function saidOn(events: Snapshot["events"], day: string): boolean {
  const from = new Date(Date.now() - 48 * 3_600_000).toISOString();
  return Object.values(events).some((event) => event.type === "energy" && !event.example && event.createdAt > from && dayOf(new Date(event.createdAt)) === day);
}

/** Asked once a day, on opening Inicio. Never in the middle of something, nor after serious distress. */
export function EnergyOfTheDay() {
  const snapshot = useApp((state) => state.snapshot), writing = useWriting(), busy = useRef(false);
  useEffect(() => { busy.current = writing; }, [writing]);
  // Looked at when arriving, not when the clock strikes twelve with the page open.
  const [day, setDay] = useState(() => dayOf(new Date())), [left, setLeft] = useState(() => leftFor(day));
  useEffect(() => {
    const look = () => { if (document.visibilityState !== "visible" || busy.current) return; const today = dayOf(new Date()); setDay(today); setLeft(leftFor(today)); };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  const said = useMemo(() => saidOn(snapshot.events, day), [snapshot.events, day]);
  if (left || said || isSensitive(snapshot, new Date())) return null;
  return <EnergyCard leave="Ahora no" onClose={() => { try { localStorage.setItem(LATER, dayOf(new Date())); } catch { /* It will ask again next time. */ } setLeft(true); }} />;
}

export function EnergyCard({ leave, onClose }: { leave: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), heading = useRef<HTMLHeadingElement>(null);
  const setEnergy = useApp((state) => state.setEnergy), pet = useCompanion("petHome"), energy = useApp((state) => preferencesOf(state.snapshot).energy), changing = leave !== "Ahora no";
  useEffect(() => {
    const element = dialog.current, back = document.activeElement;
    element?.showModal(); heading.current?.focus();
    return () => { element?.close(); if (back instanceof HTMLElement && back.isConnected) back.focus(); };
  }, []);
  // Out of whatever opens it, so that it does not take its look.
  return createPortal(
    <dialog ref={dialog} className="dialog energy-card" aria-labelledby="energia-de-hoy" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div>
        <h2 id="energia-de-hoy" ref={heading} tabIndex={-1}>¿Cuánta energía tienes{changing ? " ahora" : " hoy"}?</h2>
        <ul>{CHOICES.map(({ value, label, hint, mood, view }) => (
          <li key={value}><button type="button" aria-pressed={changing ? energy === value : undefined} onClick={() => { setEnergy(value); onClose(); }}>
            {pet && <span className="energy-scene" aria-hidden="true"><img src={artOf(`casa/view-${view}`)} alt="" /><Axolotl mood={mood} sizes="130px" /></span>}
            <span className="energy-words"><strong>{label}</strong> <small>{hint}</small></span></button></li>))}</ul>
        <button type="button" className="text-button" onClick={onClose}>{leave}</button>
      </div>
    </dialog>, document.body);
}
