"use client";
import { addDays, dayOf, duration } from "@/domain/dates";
import { FOR_NOW, FOR_NOW_TEXT, forNow, MOST_DAYS, sundayOf, untilText } from "@/domain/for-now";
import type { DayPart } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { DaysPicker, weekdayNames } from "../habits/RuleEditor";
import { Hours, More, Options, Pick, Setting, Switch, usePreferences } from "./parts";

const PARTS: [DayPart, string][] = [["morning", "Mañana"], ["afternoon", "Tarde"], ["evening", "Noche"]];
const LOADS = [120, 180, 240, 300, 360, 480];
export function YourTime() {
  const configure = useApp((state) => state.configure), preferences = usePreferences();
  const { workDays, dayStart, dayEnd, dayHours, workStart, workEnd, lightParts } = preferences;
  const without = (day: string) => Object.fromEntries(Object.entries(dayHours).filter(([key]) => key !== day));
  return (
    <>
      <ForNowSetting />
      <Setting id="dias"><DaysPicker label="Días en los que trabajas" days={workDays} onChange={(days) => configure({ workDays: days })} /></Setting>
      <Setting id="horas"><Hours start={dayStart} end={dayEnd} onSave={(start, end) => configure({ dayStart: start, dayEnd: end })} /></Setting>
      <Setting id="planificar"><Options name="planWith" label="Cómo te gusta planificar" options={[["days", "Flexible", "Te propongo un día."], ["hours", "Con horas", "Te propongo un hueco libre."]]} /></Setting>
      <Setting id="energia"><Options name="energyWeight" label="Cuánto cuenta la energía" options={[["much", "Mucho"], ["normal", "Normal"], ["none", "Nada"]]} /></Setting>
      <Setting id="tareas"><Pick name="taskView" label="Tareas se abre en" options={[["hoy", "Hoy"], ["proximas", "Próximas"], ["bandeja", "Bandeja"], ["proyectos", "Proyectos"], ["todas", "Todas"]]} /></Setting>
      <Switch id="pequenas" name="smallSteps" />
      <More>
        <Setting id="calendario"><Pick name="calendarView" label="Calendario se abre en" options={[["auto", "Automático"], ["dia", "Día"], ["semana", "Semana"], ["mes", "Mes"]]} /></Setting>
        <Setting id="horas-distintas"><ul className="rows">{weekdayNames().map(([day, name]) => { const own = dayHours[String(day)]; return <li key={day}><label className="check"><input type="checkbox" checked={!!own} onChange={(event) => configure({ dayHours: event.target.checked ? { ...dayHours, [day]: { start: dayStart, end: dayEnd } } : without(String(day)) })} /> <span>{name.charAt(0).toUpperCase() + name.slice(1)}</span></label>{own && <Hours start={own.start} end={own.end} labels={["de", "a"]} onSave={(start, end) => configure({ dayHours: { ...dayHours, [day]: { start, end } } })} />}</li>; })}</ul></Setting>
        <Setting id="trabajo">{workStart && workEnd ? <><Hours start={workStart} end={workEnd} onSave={(start, end) => configure({ workStart: start, workEnd: end })} /><button type="button" className="text-button" onClick={() => configure({ workStart: null, workEnd: null })}>Quitar el horario de trabajo</button></> : <button type="button" className="button" onClick={() => configure({ workStart: "09:00", workEnd: "17:00" })}>Poner un horario</button>}</Setting>
        <Setting id="respiro"><Options name="buffer" label="Respiro entre cosas" options={[[0, "Ninguno"], [10, "10 min"], [15, "15 min"], [30, "30 min"]]} /></Setting>
        <Setting id="carga"><Pick name="dayLoad" label="Cuánto cabe en un día" options={[[null, "Lo que quepa"], ...LOADS.map((minutes) => [minutes, duration(minutes)] as const)]} /></Setting>
        <Setting id="duracion"><Pick name="defaultMinutes" label="Duración si no se sabe" options={[...new Set([5, 10, 15, 20, 30, 45, 60, preferences.defaultMinutes])].sort((a, b) => a - b).map((minutes) => [minutes, duration(minutes)] as const)} /></Setting>
        <Setting id="orden"><Options name="taskSort" label="Orden de las tareas" options={[["recent", "Las últimas primero"], ["date", "Por fecha"], ["smart", "Lo que te recomendaría"]]} /></Setting>
        <Setting id="agrupar"><Options name="taskGroup" label="Agrupar las tareas" options={[["none", "Sin agrupar"], ["project", "Por proyecto"], ["category", "Por área"]]} /></Setting>
        <Switch id="pasos" name="stepsOpen" />
        <Switch id="archivadas" name="searchArchived" />
        <Setting id="ligero"><fieldset className="choices"><legend className="sr-only">Momentos para algo ligero</legend>{PARTS.map(([part, name]) => <label className="check" key={part}><input type="checkbox" checked={lightParts.includes(part)} onChange={(event) => configure({ lightParts: event.target.checked ? [...lightParts, part] : lightParts.filter((item) => item !== part) })} /> <span>{name}</span></label>)}</fieldset></Setting>
      </More>
    </>
  );
}

/** Something that is so for a few days. It has an end from the start, so nobody has to remember to undo it. */
function ForNowSetting() {
  const { snapshot, setForNow } = useApp(), today = dayOf(new Date()), now = forNow(snapshot, new Date()), until = (now && snapshot.memories[FOR_NOW]?.until) || sundayOf(today);
  return <Setting id="estos-dias"><fieldset className="options"><legend className="sr-only">Cómo van estos días</legend>{([[null, "Como siempre"], ["tired", "Voy con menos energía"], ["busy", "Tengo poco tiempo"]] as const).map(([value, name]) => <label key={name}><input type="radio" name="estos-dias" checked={now === value} onChange={() => setForNow(value, until)} /><span><strong>{name}</strong></span></label>)}</fieldset>
    {now && <><label className="hours">Hasta <input type="date" min={today} max={addDays(today, MOST_DAYS)} value={until} onChange={(event) => { if (event.target.value) setForNow(now, event.target.value); }} /></label><p role="status">{FOR_NOW_TEXT[now].use} {untilText(until, today)}. Después vuelve todo a como siempre.</p></>}</Setting>;
}
