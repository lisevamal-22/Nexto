"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { usePreferences } from "@/components/settings/parts";
import { QuickAdd } from "@/components/QuickAdd";
import { useNow } from "@/components/useNow";
import { AllView, DoneView, InboxView, ProjectsView, TodayView, UpcomingView } from "./views";

const VIEWS = [["hoy", "Hoy", TodayView], ["proximas", "Próximas", UpcomingView], ["bandeja", "Bandeja", InboxView], ["proyectos", "Proyectos", ProjectsView], ["todas", "Todas", AllView], ["terminadas", "Terminadas", DoneView]] as const;

function Tasks() {
  const asked = useSearchParams().get("vista");
  const { taskView } = usePreferences();
  const [key, , View] = VIEWS.find(([name]) => name === (asked ?? taskView)) ?? VIEWS[0];
  const now = useNow();
  return (
    <div className="page tasks" data-view={key}>
      <h1>Tareas</h1>
      <nav className="views" aria-label="Vistas de tareas">{VIEWS.map(([name, label]) => <Link key={name} href={`/tareas?vista=${name}`} aria-current={name === key ? "page" : undefined}>{label}</Link>)}</nav>
      {key !== "proyectos" && key !== "terminadas" && <QuickAdd key={key} label={key === "bandeja" ? "Apuntar algo sin ordenar" : "Tarea nueva"} inbox={key === "bandeja"} />}
      <View now={now} />
    </div>
  );
}
export default function Page() { return <Suspense><Tasks /></Suspense>; }
