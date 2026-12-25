"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { clock, dayOf } from "@/domain/dates";
import { isShown } from "@/domain/notices";
import { zoneOf } from "@/domain/preferences";
import { offerFor } from "@/domain/review";
import { hrefOf, zoneName } from "@/domain/settings";
import type { Preferences } from "@/domain/types";
import { preferencesOf, useApp } from "@/state/app-store";
import { DaysPicker } from "./habits/RuleEditor";
import { Hours } from "./settings/parts";

const saveQuietly = (patch: Partial<Preferences>) => useApp.getState().settle(patch);
/** At most one thing above the rest of Inicio, and each one a single time. */
export function HomeNotes({ now }: { now: Date }) {
  const { snapshot, setZone, configure } = useApp(), preferences = preferencesOf(snapshot);
  const [device, setDevice] = useState<string | null>(null);
  useEffect(() => { try { setDevice(Intl.DateTimeFormat().resolvedOptions().timeZone || null); } catch { /* Then there is nothing to offer. */ } }, []);
  if (preferences.setup === "open") return <Setup />;
  const own = zoneOf(preferences);
  if (device && device !== own && device !== preferences.zoneRefused && !sameClock(device, own, now)) return <Card text={`Tu dispositivo está en la hora de ${zoneName(device, now)}. ¿Quieres usarla?`}>
    <button type="button" className="button" onClick={() => setZone(device)}>Usarla desde ahora</button><button type="button" className="button quiet" onClick={() => saveQuietly({ zoneRefused: device })}>Seguir con la mía</button></Card>;
  const missed = Object.values(snapshot.notices).filter((notice) => notice.missed && !notice.read && isShown(notice, snapshot)).length;
  if (missed) return <Card text={missed === 1 ? "Mientras no estabas quedó un aviso." : "Mientras no estabas quedaron unos avisos."}><Link className="button" href="/avisos">Verlos</Link></Card>;
  if (!preferences.noticesTold) return <Card text="Nexto también te avisa ahora de tus citas y de las fechas límite, mientras lo tengas abierto.">
    <button type="button" className="button" onClick={() => saveQuietly({ noticesTold: true, lastOffer: dayOf(now) })}>Vale</button><Link className="button quiet" href={hrefOf("clases")} onClick={() => saveQuietly({ noticesTold: true, lastOffer: dayOf(now) })}>Elegir cuáles</Link></Card>;
  const offer = offerFor(snapshot, now);
  if (!offer) return null;
  const done = { offers: [...preferences.offers, offer], lastOffer: dayOf(now) };
  return offer === "home" ? <Card text="Puedes elegir qué ves en Inicio, y en qué orden."><Link className="button" href={hrefOf("inicio")} onClick={() => saveQuietly(done)}>Elegirlo</Link><button type="button" className="button quiet" onClick={() => saveQuietly(done)}>Está bien así</button></Card>
    : <Card text={`¿Te gustaría un repaso corto de la semana, los domingos a las ${clock(preferences.weeklyAt)}?`}><button type="button" className="button" onClick={() => { saveQuietly(done); configure({ weeklyReview: true }); }}>Sí, probarlo</button><button type="button" className="button quiet" onClick={() => saveQuietly(done)}>No, gracias</button></Card>;
}
const Card = ({ text, children }: { text: string; children: React.ReactNode }) => <aside className="home-note"><p>{text}</p><div className="choices">{children}</div></aside>;
/** Two names for the same hours are not worth a question. */
const sameClock = (a: string, b: string, now: Date) => [now, new Date(now.getTime() + 182 * 86_400_000)].every((at) => { const read = (timeZone: string) => new Intl.DateTimeFormat("en-GB", { timeZone, dateStyle: "short", timeStyle: "short" }).format(at); return read(a) === read(b); });

/** Four questions with an answer already chosen. Closing it leaves everything working. */
function Setup() {
  const { snapshot } = useApp(), preferences = preferencesOf(snapshot), [step, setStep] = useState(-1), [name, setName] = useState(preferences.name);
  const change = saveQuietly, close = () => saveQuietly({ setup: "done" }), next = () => (step === 3 ? close() : setStep(step + 1));
  const radio = <K extends "tone">(key: K, value: Preferences[K], text: string) => <label><input type="radio" name={key} checked={preferences[key] === value} onChange={() => change({ [key]: value } as Partial<Preferences>)} /><span><strong>{text}</strong></span></label>;
  const steps = [
    ["¿Cómo te llamas?", <input key="n" className="text-field" aria-label="Tu nombre" autoFocus maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />],
    ["¿Qué días trabajas y qué horas tienes?", <div key="d"><DaysPicker label="Días en los que trabajas" days={preferences.workDays} onChange={(workDays) => change({ workDays })} /><Hours start={preferences.dayStart} end={preferences.dayEnd} onSave={(dayStart, dayEnd) => change({ dayStart, dayEnd })} /></div>],
    ["¿Cómo te hablo?", <fieldset key="t" className="options"><legend className="sr-only">Tono</legend>{radio("tone", "adaptive", "Según lo que cuentes")}{radio("tone", "supportive", "Cercano")}{radio("tone", "direct", "Directo")}</fieldset>],
    ["¿Te aviso de citas, fechas límite y lo que tú pongas?", <fieldset key="a" className="options"><legend className="sr-only">Avisos</legend>{([[true, "Sí, con Nexto abierto"], [false, "No, sin avisos"]] as const).map(([value, text]) => <label key={text}><input type="radio" name="avisos" checked={preferences.reminders === value} onChange={() => change({ reminders: value })} /><span><strong>{text}</strong></span></label>)}</fieldset>],
  ] as const;
  if (step < 0) return <aside className="home-note"><p><strong>¿Lo ajustamos a ti?</strong> Un minuto.</p><div className="choices"><button type="button" className="button" onClick={() => setStep(0)}>Vale</button><button type="button" className="button quiet" onClick={close}>No hace falta</button></div></aside>;
  const [question, field] = steps[step]!;
  return <aside className="home-note" aria-live="polite"><form onSubmit={(event) => { event.preventDefault(); if (step === 0) change({ name: name.trim() }); next(); }}><h2>{question}</h2>{field}<div className="choices"><button type="submit" className="button primary">{step === 3 ? "Listo" : "Siguiente"}</button><button type="button" className="button quiet" onClick={next}>Saltar</button><button type="button" className="button quiet" onClick={close}>Dejarlo aquí</button></div></form></aside>;
}
