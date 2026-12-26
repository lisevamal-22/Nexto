"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Companion, useCompanion, useLine, useWriting } from "@/components/companion/Companion";
import { Composer } from "@/components/Composer";
import { HomeModules } from "@/components/HomeModules";
import { HomeNotes } from "@/components/HomeNotes";
import { Welcome } from "@/components/Welcome";
import { EnergyOfTheDay } from "@/components/EnergyCard";
import { fitted } from "@/components/fitted";
import { NextMove, useMoves } from "@/components/NextMove";
import { useNow } from "@/components/useNow";
import { dayOf, hourOf, longDay } from "@/domain/dates";
import { levelOf } from "@/domain/recognition";
import { capitalize } from "@/domain/text";
import { hasExamples, preferencesOf, useApp } from "@/state/app-store";

export default function Home() {
  const router = useRouter();
  const { snapshot, deleteExamples, returning, moment, greet } = useApp();
  const now = useNow();
  const resting = useMoves().length === 0;
  const hour = hourOf(now), today = dayOf(now);
  const pet = useCompanion("petHome"), writing = useWriting(), line = useLine(moment);
  const { points, name, home, calm } = preferencesOf(snapshot);

  if (returning) return <Welcome />;
  const greeting = `${hour < 6 || hour >= 21 ? "Buenas noches" : hour < 14 ? "Buenos días" : "Buenas tardes"}${name && `, ${name}`}`;
  return (
    <div className="page home">
      <EnergyOfTheDay />
      <header className="home-head">
        <div><p>{capitalize(longDay(today))}</p><h1 style={fitted(greeting)}>{greeting}</h1></div>
      </header>
      <div className={pet ? "stage" : "stage stage-alone"}>
        {pet && <><button type="button" className="pet" aria-label="Saludar al ajolote" onClick={greet}><Companion place="petHome" moment={moment?.what ?? (writing ? "writing" : resting ? "empty" : "nothing")} /></button>
          <div className="pet-line"><p role="status">{line}</p><Link href="/ajolote">{points ? `Nivel ${levelOf(snapshot.rewards).level}, su cuarto` : "Su cuarto"}</Link></div></>}
        <NextMove />
        {/* After the next step, so that it never pushes it down. Where there is room, it is drawn beside the axolotl. */}
        <HomeNotes now={now} />
      </div>
      <p className="rescue-link">¿Hoy es demasiado? <Link href="/rescate">Entrar en modo rescate</Link></p>
      <div className="floating"><Composer variant="bar" onDone={() => router.push("/desbloquear")} /></div>
      <HomeModules modules={home} now={now} folded={calm} />
      {hasExamples(snapshot) && <p className="example-note"><span className="tag">Datos de ejemplo</span> Esta semana es inventada, para que veas cómo funciona. <button type="button" className="text-button" onClick={deleteExamples}>Borrar ejemplos</button></p>}
    </div>
  );
}
