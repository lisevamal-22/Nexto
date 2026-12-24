"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Axolotl, type Mood } from "@/components/Axolotl";
import { Composer } from "@/components/Composer";
import { Welcome } from "@/components/Welcome";
import { EnergyPicker, NextMove, useMoves } from "@/components/NextMove";
import { useNow } from "@/components/useNow";
import { entriesBetween } from "@/domain/calendar";
import { amountOf } from "@/domain/habits";
import { dayOf, hourOf, longDay } from "@/domain/dates";
import { capitalize } from "@/domain/text";
import { hasExamples, useApp } from "@/state/app-store";

const LINES = ["Está contento de verte.", "Mueve las branquias para saludarte.", "Te enseña una piedra que le gusta.", "Se queda contigo un rato."];

export default function Home() {
  const router = useRouter();
  const { snapshot, deleteExamples, returning } = useApp();
  const now = useNow();
  const resting = useMoves().length === 0;
  const hour = hourOf(now), today = dayOf(now);
  const night = hour >= 23 || hour < 7;
  const [greetings, setGreetings] = useState(0);
  const [awake, setAwake] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const mood: Mood = awake ? "celebrate" : night || resting ? "sleep" : "idle";

  const appointments = entriesBetween(snapshot, today, today, today).filter((entry) => entry.start && entry.open);
  const steps = Object.values(snapshot.events)
    .filter((event) => ["micro_done", "partial", "task_done"].includes(event.type) && dayOf(new Date(event.createdAt)) === today && event.taskId && snapshot.tasks[event.taskId])
    .map((event) => ({ id: event.id, at: event.createdAt, title: snapshot.tasks[event.taskId!]!.title, note: event.type === "task_done" ? "Terminada" : event.type === "partial" ? "Un rato" : "Un paso" }));
  const habits = Object.values(snapshot.habitLogs).filter((log) => log.day === today && log.state !== "skipped" && snapshot.habits[log.habitId])
    .map((log) => ({ id: log.id, at: log.entries.at(-1)?.at ?? log.createdAt, title: snapshot.habits[log.habitId]!.name, note: amountOf(log) && log.target ? `${amountOf(log)} ${log.target.unit}` : log.state === "partial" ? "Un rato" : "Hecho" }));
  const advances = [...steps, ...habits].sort((a, b) => a.at.localeCompare(b.at));
  if (returning) return <Welcome />;
  return (
    <div className="page home">
      <header className="home-head">
        <div><p>{capitalize(longDay(today))}</p><h1>{hour < 6 || hour >= 21 ? "Buenas noches" : hour < 14 ? "Buenos días" : "Buenas tardes"}</h1></div>
        <EnergyPicker />
      </header>
      <div className="stage">
        <button type="button" className="pet" aria-label="Saludar al ajolote" onClick={() => { setGreetings(greetings + 1); setAwake(true); clearTimeout(timer.current); timer.current = setTimeout(() => setAwake(false), 2600); }}><Axolotl mood={mood} /></button>
        <p className="pet-line" role="status">{awake ? LINES[(greetings - 1) % LINES.length] : ""}</p>
        <NextMove />
      </div>
      <p className="rescue-link">¿Hoy es demasiado? <Link href="/rescate">Entrar en modo rescate</Link></p>
      <div className="floating"><Composer variant="bar" onDone={() => router.push("/desbloquear")} /></div>
      <div className="day">
        <section aria-labelledby="hoy"><h2 id="hoy">Hoy tienes</h2>
          {appointments.length ? <ul>{appointments.map((entry) => <li key={entry.key}><time>{entry.start}</time><span>{entry.title}{entry.kind === "plan" && <small>Lo planeaste tú</small>}</span></li>)}</ul> : <p className="muted">Nada con hora fija.</p>}</section>
        <section aria-labelledby="avances"><h2 id="avances">Ya has avanzado en</h2>
          {advances.length ? <ul>{advances.map((event) => <li key={event.id}><span className="mark" aria-hidden="true" /><span>{event.title}<small>{event.note}</small></span></li>)}</ul> : <p className="muted">Aquí aparecerá cada paso, por pequeño que sea.</p>}</section>
      </div>
      {hasExamples(snapshot) && <p className="example-note"><span className="tag">Datos de ejemplo</span> Esta semana es inventada, para que veas cómo funciona. <button type="button" className="text-button" onClick={deleteExamples}>Borrar ejemplos</button></p>}
    </div>
  );
}
