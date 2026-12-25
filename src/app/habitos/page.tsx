"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { HabitCreate } from "@/components/habits/HabitCreate";
import { usePreferences } from "@/components/settings/parts";
import { useNow } from "@/components/useNow";
import { AllHabits, RhythmView, RoutinesView, TodayHabits } from "./views";

const VIEWS = [["hoy", "Hoy", TodayHabits], ["todos", "Todos", AllHabits], ["rutinas", "Rutinas", RoutinesView], ["ritmo", "Mi ritmo", RhythmView]] as const;

function Habits() {
  const params = useSearchParams(), { habitView } = usePreferences(), asked = params.get("vista") ?? (params.get("nuevo") ? "hoy" : habitView);
  const [key, , View] = VIEWS.find(([name]) => name === asked) ?? VIEWS[0];
  const now = useNow();
  return (
    <div className="page tasks habits">
      <h1>Hábitos</h1>
      <nav className="views" aria-label="Vistas de hábitos">{VIEWS.map(([name, label]) => <Link key={name} href={`/habitos?vista=${name}`} aria-current={name === key ? "page" : undefined}>{label}</Link>)}</nav>
      {(key === "hoy" || key === "todos") && <HabitCreate key={params.get("nuevo") ?? ""} start={params.get("nuevo") ?? ""} />}
      <View now={now} />
    </div>
  );
}
export default function Page() { return <Suspense><Habits /></Suspense>; }
