"use client";
import { useEffect, useMemo, useState } from "react";
import { moodOf, type Moment, type Mood } from "@/domain/companion";
import { hourOf } from "@/domain/dates";
import { isSensitive } from "@/domain/safety";
import { lineOf, voiceOf } from "@/domain/voice";
import { preferencesOf, useApp } from "@/state/app-store";
import { Axolotl } from "../Axolotl";

/** Its three places in the app, each with its own switch. Its room is always there. */
type PlaceName = "petHome" | "petDone" | "petReturn";
export function useCompanion(place: PlaceName): boolean {
  const snapshot = useApp((state) => state.snapshot);
  const sensitive = useMemo(() => isSensitive(snapshot, new Date()), [snapshot.messages]); // eslint-disable-line react-hooks/exhaustive-deps
  return preferencesOf(snapshot)[place] && !sensitive;
}

/** With celebrations off it is pleased, without a party. */
export function useMood(moment: Moment, hour = hourOf(new Date())): Mood {
  const { celebrations } = preferencesOf(useApp((state) => state.snapshot));
  const mood = moodOf(moment, hour);
  return (mood === "celebrating" || mood === "excited") && !celebrations ? "happy" : mood;
}
/** The axolotl in one of its places, or nothing at all. */
export function Companion({ place, moment, className, sizes }: { place: PlaceName; moment: Moment; className?: string; sizes?: string }) {
  const visible = useCompanion(place), mood = useMood(moment);
  return visible ? <Axolotl mood={mood} className={className} sizes={sizes} /> : null;
}

let said: string | null = null;
/** A new line for each moment, never the last one again. */
export function useLine(moment: { what: Moment; id: string } | null): string {
  const [line, setLine] = useState("");
  const id = moment?.id, what = moment?.what;
  useEffect(() => {
    const voice = what ? voiceOf(what) : null;
    setLine(voice ? (said = lineOf(voice, said, Math.random())) : "");
  }, [id, what]);
  return line;
}

/** Someone is in the middle of writing: there is text in the field that has the focus. */
export function useWriting(): boolean {
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    const look = () => { const field = document.activeElement; setWriting((field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && !["checkbox", "radio", "range", "button", "submit"].includes(field.type))) && field.value.trim() !== ""); };
    const later = () => setTimeout(look, 0);
    for (const type of ["focusin", "focusout", "input"]) document.addEventListener(type, later);
    return () => { for (const type of ["focusin", "focusout", "input"]) document.removeEventListener(type, later); };
  }, []);
  return writing;
}
export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => { const media = matchMedia(query), read = () => setMatches(media.matches); read(); media.addEventListener("change", read); return () => media.removeEventListener("change", read); }, [query]);
  return matches;
}
