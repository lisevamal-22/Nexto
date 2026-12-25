"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { entriesBetween } from "@/domain/calendar";
import { addDays, clock, dayOf, relativeDay } from "@/domain/dates";
import { zoneOf } from "@/domain/preferences";
import { CITIES, zoneName } from "@/domain/settings";
import { capitalize } from "@/domain/text";
import type { Snapshot } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { Avatar } from "../Avatar";
import { Options, Setting, usePreferences } from "./parts";

const SIDE = 160;
/** Drawn again at a small size, so the original and what it says about where it was taken never get stored. */
async function shrink(file: File): Promise<string | null> {
  try {
    const image = await createImageBitmap(file), side = Math.min(image.width, image.height), canvas = Object.assign(document.createElement("canvas"), { width: SIDE, height: SIDE });
    canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch { return null; }
}
const appointmentsOf = (snapshot: Snapshot, today: string) => entriesBetween(snapshot, today, addDays(today, 60), today).filter((entry) => entry.task?.appointment && entry.start && entry.open && !entry.task.example);

export function AboutYou() {
  const { configure, setZone, notify, zoneChanged, closeZoneReview, snapshot } = useApp(), preferences = usePreferences();
  const picker = useRef<HTMLInputElement>(null), [zones, setZones] = useState<string[]>([]), [asking, setAsking] = useState<string | null>(null);
  const zone = zoneOf(preferences), today = dayOf(new Date()), upcoming = appointmentsOf(snapshot, today);
  useEffect(() => setZones([...new Set([...Object.keys(CITIES), ...Intl.supportedValuesOf("timeZone")])]), []);
  return (
    <>
      <Setting id="nombre"><input className="text-field" aria-label="Tu nombre" maxLength={40} defaultValue={preferences.name} key={preferences.name} autoComplete="given-name" placeholder="Como quieras que te llame" onBlur={(event) => configure({ name: event.target.value.trim() })} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /></Setting>
      <Setting id="imagen" note={preferences.picture === "initial" && !preferences.name ? "La inicial saldrá cuando escribas tu nombre." : undefined}>
        <div className="picture"><Avatar size={64} /><Options name="picture" label="Tu imagen" options={[["axolotl", "Ajolote"], ["initial", "Inicial"], ...(preferences.photo ? [["photo", "Foto"] as const] : [])]} /></div>
        <div className="choices"><button type="button" className="button" onClick={() => picker.current?.click()}>{preferences.photo ? "Cambiar la foto" : "Elegir una foto"}</button>{preferences.photo && <button type="button" className="button quiet" onClick={() => configure({ photo: null, picture: "axolotl" }, "Foto quitada.")}>Quitarla</button>}</div>
        <input ref={picker} type="file" accept="image/*" hidden aria-label="Elegir una foto" onChange={async (event) => { const file = event.target.files?.[0]; event.target.value = ""; if (!file) return; const photo = file.size > 30_000_000 ? null : await shrink(file); if (photo) configure({ photo, picture: "photo" }); else notify("No he podido leer esa imagen. Prueba con otra."); }} /></Setting>
      <Setting id="zona">
        <span className="select"><select aria-label="Zona horaria" value={asking ?? zone} onChange={(event) => setAsking(event.target.value === zone ? null : event.target.value)}>{(zones.includes(zone) ? zones : [zone, ...zones]).map((item) => <option key={item} value={item}>{CITIES[item] ?? item.replaceAll("_", " ").replace("/", ", ")}</option>)}</select></span>
        {asking && <div className="item-ask"><p>Desde ahora, los días y las horas serán los de {zoneName(asking)}. Allí son las {clock(new Intl.DateTimeFormat("en-GB", { timeZone: asking, hour: "2-digit", minute: "2-digit" }).format(new Date()))}. Lo que ya hiciste se queda en su día, y tus citas conservan la hora que escribiste.</p><div className="choices"><button type="button" className="button primary" onClick={() => { setZone(asking); setAsking(null); }}>Cambiar la zona</button><button type="button" className="button" onClick={() => setAsking(null)}>Dejar la de ahora</button></div></div>}
        {zoneChanged && <div className="item-ask" role="status">{upcoming.length ? <><p>Estas citas siguen a la hora que escribiste. Mira si alguna cambia.</p><ul className="rows">{upcoming.slice(0, 10).map((entry) => <li key={entry.key}><span>{entry.title}<small>{capitalize(relativeDay(entry.day, today))} a las {clock(entry.start!)}</small></span><Link className="button" href={`/tareas/${entry.task!.id}`}>Cambiarla</Link></li>)}</ul></> : <p>No tienes citas por delante, así que no hay nada que revisar.</p>}<div className="choices"><button type="button" className="button" onClick={closeZoneReview}>Está bien así</button></div></div>}</Setting>
      <Setting id="hora"><Options name="hour12" label="Cómo escribo la hora" options={[[false, "18:30"], [true, "6:30 p. m."]]} /></Setting>
      <Setting id="fecha"><Options name="shortDates" label="Cómo escribo las fechas" options={[[false, "24 de diciembre"], [true, "24/12/2026"]]} /></Setting>
      <Setting id="semana"><Options name="weekFromSunday" label="La semana empieza en" options={[[false, "Lunes"], [true, "Domingo"]]} /></Setting>
      <Setting id="abrir"><Options name="openAt" label="Al abrir Nexto" options={[["/", "Inicio"], ["/tareas", "Tareas"], ["/calendario", "Calendario"], ["/habitos", "Hábitos"]]} /></Setting>
      <p className="muted">Nexto está solo en español.</p>
    </>
  );
}
