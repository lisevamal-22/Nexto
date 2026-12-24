"use client";
import { preferencesOf, useApp } from "@/state/app-store";
import type { Preferences } from "@/domain/types";
import { playDone } from "./sound";

const MOTION: [Preferences["motion"], string, string][] = [["all", "Todas", "También los saltos y las celebraciones."], ["soft", "Suaves", "Solo respira y parpadea."], ["none", "Ninguna", "Todo quieto."]];

export function CompanionSettings() {
  const { snapshot, setCompanion } = useApp();
  const { motion, celebrations, sound, points, petHome, petDone, petReturn } = preferencesOf(snapshot);
  const check = (checked: boolean, label: string, change: (on: boolean) => void) => <label className="check"><input type="checkbox" checked={checked} onChange={(event) => change(event.target.checked)} /> {label}</label>;
  return (
    <section id="ajolote"><h2>Ajolote y reconocimientos</h2>
      <p>Nada de esto cambia cómo funciona lo demás. Puedes apagarlo todo y seguir igual.</p>
      <fieldset className="tones motion"><legend>Animaciones</legend>{MOTION.map(([value, label, text]) => <label key={value}><input type="radio" name="animaciones" checked={motion === value} onChange={() => setCompanion({ motion: value })} /><span><strong>{label}</strong>{text}</span></label>)}</fieldset>
      <p className="hint">Si tu dispositivo pide menos movimiento, aquí no se mueve nada, elijas lo que elijas.</p>
      {check(celebrations, "Celebrar lo que termino", (on) => setCompanion({ celebrations: on }))}
      {check(sound, "Tres notas suaves al terminar algo", (on) => { setCompanion({ sound: on }); if (on) playDone(); })}
      {check(points, "Puntos, niveles y logros", (on) => setCompanion({ points: on }))}
      {!points && <p className="hint" role="status">No verás ninguna cifra y todo lo del cuarto está disponible. Se siguen apuntando por si algún día quieres verlos.</p>}
      <fieldset className="check-group"><legend>Dónde quieres ver al ajolote</legend>
        {check(petHome, "En Inicio y Desbloquear", (on) => setCompanion({ petHome: on }))}
        {check(petDone, "Al empezar y al terminar algo", (on) => setCompanion({ petDone: on }))}
        {check(petReturn, "Al volver y en modo rescate", (on) => setCompanion({ petReturn: on }))}</fieldset>
      <p className="hint">Su cuarto sigue siempre en «Ajolote».</p>
    </section>
  );
}
