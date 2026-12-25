"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { tomorrowStart } from "@/domain/converse";
import { clock } from "@/domain/dates";
import { isSilenced } from "@/domain/notices";
import { silenceText } from "@/domain/settings";
import { useApp } from "@/state/app-store";
import { weekdayNames } from "../habits/RuleEditor";
import { useNow } from "../useNow";
import { Check, Hours, More, Options, Pick, Setting, Switch, Time, usePreferences } from "./parts";

export type Permission = "granted" | "denied" | "default" | "missing";
export function useNotificationPermission(): Permission {
  const [state, setState] = useState<Permission>("default");
  useEffect(() => { const read = () => setState("Notification" in window ? Notification.permission : "missing"); read(); addEventListener("focus", read); return () => removeEventListener("focus", read); }, []);
  return state;
}
export function Silence() {
  const { snapshot, configure } = useApp(), preferences = usePreferences(), now = useNow();
  const on = isSilenced(preferences, Math.max(now.getTime(), Date.now()));
  const until = (at: string | null) => configure({ silence: { from: new Date().toISOString(), until: at } }, "Avisos en silencio.");
  return on ? <div className="choices"><p role="status">{silenceText(preferences.silence!.until, new Date())}.</p><button type="button" className="button" onClick={() => configure({ silence: null }, "Los avisos vuelven a funcionar.")}>Volver a avisar</button></div>
    : <div className="choices"><button type="button" className="button" onClick={() => until(new Date(Date.now() + 3_600_000).toISOString())}>Una hora</button><button type="button" className="button" onClick={() => until(tomorrowStart(snapshot, new Date()))}>Hasta mañana</button><button type="button" className="button" onClick={() => until(null)}>Hasta que lo diga</button></div>;
}

export function NoticeSettings() {
  const configure = useApp((state) => state.configure), preferences = usePreferences(), permission = useNotificationPermission();
  const [refused, setRefused] = useState(false);
  const { reminders, noticeLevel, systemNotices, quiet, quietStart, quietEnd, dailyReview, dailyAt, weeklyReview, weeklyAt, noticeAppointments } = preferences;
  const amount = reminders ? noticeLevel : "none";
  const system = async (wanted: boolean) => {
    setRefused(false);
    if (!wanted) return configure({ systemNotices: false });
    const answer = await Notification.requestPermission().catch(() => "denied" as const);
    if (answer === "granted") configure({ systemNotices: true }); else setRefused(true);
  };
  const levels = [["all", "Todos", "Todas las clases que hay."], ["important", "Solo lo importante", "Citas, fechas límite y tratamientos."], ["choose", "Elegir", "Las clases que marques."], ["none", "Ninguno", "No sale nada, tampoco en la campana."]] as const;
  return (
    <>
      <Setting id="avisar"><fieldset className="options options-wide"><legend className="sr-only">Avisos</legend>{levels.map(([value, name, text]) => <label key={value}><input type="radio" name="avisos" checked={amount === value} onChange={() => configure(value === "none" ? { reminders: false } : { reminders: true, noticeLevel: value })} /><span><strong>{name}</strong>{text}</span></label>)}</fieldset></Setting>
      {reminders && <>
        <Setting id="silencio"><Silence /></Setting>
        {noticeLevel === "choose" && <Setting id="clases"><div className="check-group">
          <Check name="noticeMine">Lo que pones tú, en tareas, hábitos y rutinas</Check>
          <Check name="noticeAppointments">Citas</Check>{noticeAppointments && <p className="check-more">Con antelación de <Pick name="appointmentLead" label="Antelación de las citas" options={[[5, "5 min"], [15, "15 min"], [30, "30 min"], [60, "una hora"]]} /></p>}
          <Check name="noticeDeadlines">Fechas límite, el día antes al empezar el día</Check>
          <Check name="noticePlans">Cuando empieza algo que planeaste con hora</Check>
          <Check name="noticeAwards">Logros y niveles, solo en la campana</Check></div></Setting>}
        <Setting id="tranquilo"><Check name="quiet">Tener un horario tranquilo</Check>{quiet && <Hours overnight start={quietStart} end={quietEnd} onSave={(start, end) => configure({ quietStart: start, quietEnd: end })} />}</Setting>
        <Setting id="sistema" note={refused || permission === "denied" ? "El navegador no lo permite. Los avisos dentro de Nexto siguen funcionando. El permiso se cambia en los ajustes del navegador para esta página, normalmente en el icono que hay junto a la dirección." : undefined}>
          {permission === "missing" ? <p className="muted">Este navegador no tiene notificaciones.</p> : <><label className="check"><input type="checkbox" checked={systemNotices && permission === "granted"} onChange={(event) => void system(event.target.checked)} /> <span>Avisar también fuera de la pestaña</span></label>{systemNotices && permission === "granted" && <Check name="noticeNames">Mostrar en ellas de qué va el aviso (otras personas podrían verlo en tu pantalla)</Check>}</>}</Setting></>}
      <Switch id="repaso-dia" name="dailyReview">{dailyReview && <Time label="A las" value={dailyAt} onSave={(time) => configure({ dailyAt: time })} />}<Link href="/repaso?de=dia">Hacerlo ahora</Link></Switch>
      <Switch id="repaso-semana" name="weeklyReview">{weeklyReview && <div className="hours"><label>El <Pick name="weeklyDay" label="Día del repaso" options={weekdayNames()} /></label><Time label="a las" value={weeklyAt} onSave={(time) => configure({ weeklyAt: time })} /></div>}<Link href="/repaso?de=semana">Hacerlo ahora</Link></Switch>
      {!reminders && (dailyReview || weeklyReview) && <p className="hint">Con los avisos apagados no te lo recuerdo, pero el repaso sigue ahí cuando quieras.</p>}
      {reminders && <More>
        <Setting id="maximo"><Options name="noticeMax" label="Cuántos al día" options={[[3, "3"], [6, "6"], [null, "Sin límite"]]} /></Setting>
        <Setting id="despues"><Options name="quietAfter" label="Después del horario tranquilo" options={[["together", "Juntos en uno", `A las ${clock(quietEnd)}, en un solo aviso.`], ["drop", "No guardarlos", "No salen después."]]} /></Setting>
      </More>}
      <p className="muted">El aviso de un hábito, una rutina o una tarea se pone en su propia página. Los que ya te han llegado están en la <Link href="/avisos">campana</Link>.</p>
    </>
  );
}
