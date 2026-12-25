"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Companion } from "@/components/companion/Companion";
import { HabitStep } from "@/components/habits/HabitStep";
import { dayOf } from "@/domain/dates";
import { logOn } from "@/domain/habits";
import { useApp } from "@/state/app-store";

export default function StartHabit() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { snapshot } = useApp();
  const habit = snapshot.habits[id], log = habit && logOn(snapshot.habitLogs, id, dayOf(new Date()));
  const [result, setResult] = useState<"done" | "partial" | null>(null);
  const [small] = useState(() => location.search.includes("minimo"));
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [result]);
  // An undo from the message brings the question back.
  useEffect(() => { if (result && !log) setResult(null); }, [result, log]);
  if (!habit || habit.status !== "active") return <div className="focus"><div className="focus-body"><h1 ref={heading} tabIndex={-1}>Este hábito ya no está activo.</h1><div className="focus-actions"><Link className="button primary large" href="/habitos">Ir a Hábitos</Link></div></div></div>;
  if (result || log?.state === "done") return (
    <div className="focus focus-celebrate"><div className="focus-body"><Companion place="petDone" sizes="270px" moment={result === "partial" ? "partial" : "habit"} />
      <h1 ref={heading} tabIndex={-1}>{result === "partial" ? "Eso cuenta." : "Hecho."}</h1>
      <p>{result === "partial" ? "Queda apuntado. Puedes seguir más tarde o dejarlo así." : `«${habit.name}» ya está por hoy.`}</p>
      <div className="focus-actions"><button type="button" className="button primary large" onClick={() => router.push("/")}>Volver a Inicio</button><Link className="button quiet" href="/habitos">Ver mis hábitos</Link></div></div></div>
  );
  return (
    <div className="focus"><Link className="button quiet focus-close" href="/"><X size={20} aria-hidden /> Salir</Link>
      <div className="focus-body"><h1 ref={heading} tabIndex={-1}>{habit.name}</h1><HabitStep habit={habit} small={small} onDone={(what) => (what === "skip" ? router.push("/") : setResult(what))} /></div></div>
  );
}
