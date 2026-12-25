"use client";
import Link from "next/link";
import { playDone } from "../companion/sound";
import { Check, Pick, Setting, Switch, usePreferences } from "./parts";

export function HabitSettings() {
  return (
    <>
      <Switch id="habitos-calendario" name="habitsInCalendar" />
      <Setting id="habitos-vista"><Pick name="habitView" label="Hábitos se abre en" options={[["hoy", "Hoy"], ["todos", "Todos"], ["rutinas", "Rutinas"], ["ritmo", "Mi ritmo"]]} /></Setting>
      <Switch id="habitos-paso" name="suggestHabits" />
      <p className="muted">La frecuencia, la cantidad y el aviso de cada uno se cambian en su página, en <Link href="/habitos?vista=todos">Hábitos</Link>.</p>
    </>
  );
}
export function PetSettings() {
  const { points } = usePreferences();
  return (
    <>
      <Switch id="puntos" name="points" note={points ? undefined : "No verás ninguna cifra y todo lo del cuarto está disponible. Se siguen apuntando por si algún día quieres verlos."} />
      <Switch id="celebrar" name="celebrations" />
      <Switch id="sonido" name="sound"><button type="button" className="text-button" onClick={playDone}>Escucharlo</button></Switch>
      <Setting id="lugares"><div className="check-group"><Check name="petHome">En Inicio y Desbloquear</Check><Check name="petDone">Al empezar y al terminar algo</Check><Check name="petReturn">Al volver y en modo rescate</Check></div></Setting>
      <p className="muted">Nada de esto cambia cómo funciona lo demás. Las animaciones están en <Link href="/configuracion/apariencia#movimiento">Apariencia y comodidad</Link>.</p>
    </>
  );
}
