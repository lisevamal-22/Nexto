"use client";
import { useState } from "react";
import { preferencesOf, useApp } from "@/state/app-store";

export function HabitSettings() {
  const { snapshot, setNotices } = useApp();
  const { habitsInCalendar, reminders, systemNotices, noticeNames } = preferencesOf(snapshot);
  const [answer, setAnswer] = useState("");
  const supported = typeof window !== "undefined" && "Notification" in window;
  const turnOn = async (wanted: boolean) => {
    setAnswer("");
    if (!wanted) return setNotices({ systemNotices: false });
    const permission = await Notification.requestPermission().catch(() => "denied" as const);
    setNotices({ systemNotices: permission === "granted" });
    if (permission !== "granted") setAnswer("El navegador no lo permite. Los avisos dentro de Nexto siguen funcionando. Si cambias de idea, el permiso está en los ajustes del navegador para esta página.");
  };
  return (
    <section><h2>Hábitos y avisos</h2>
      <p>Los avisos se ponen en cada hábito o rutina. Solo pueden llegarte mientras Nexto esté abierto en alguna pestaña, porque no hay ningún servidor detrás. Si estaba cerrado a esa hora, no llega después.</p>
      <label className="check"><input type="checkbox" checked={reminders} onChange={(event) => setNotices({ reminders: event.target.checked })} /> Permitir avisos</label>
      {reminders && supported && <label className="check"><input type="checkbox" checked={systemNotices} onChange={(event) => void turnOn(event.target.checked)} /> Avisar también fuera de la pestaña, con las notificaciones del sistema</label>}
      {reminders && systemNotices && <label className="check"><input type="checkbox" checked={noticeNames} onChange={(event) => setNotices({ noticeNames: event.target.checked })} /> Mostrar en ellas el nombre del hábito (otras personas podrían verlo en tu pantalla)</label>}
      {answer && <p className="hint" role="status">{answer}</p>}
      <label className="check"><input type="checkbox" checked={habitsInCalendar} onChange={(event) => setNotices({ habitsInCalendar: event.target.checked })} /> Mostrar hábitos y rutinas en el calendario</label>
    </section>
  );
}
