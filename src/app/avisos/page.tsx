"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Silence } from "@/components/settings/Notifications";
import { useNow } from "@/components/useNow";
import { addDays, clock, dayOf, relativeDay } from "@/domain/dates";
import { isShown, isSilenced, KEEP_DAYS, isUnread, noticeHref, unread } from "@/domain/notices";
import { capitalize } from "@/domain/text";
import type { Notice, NoticeKind } from "@/domain/types";
import { preferencesOf, useApp } from "@/state/app-store";

const KIND: Record<NoticeKind, string> = { mine: "Lo que pones tú", appointment: "Citas", deadline: "Fechas límite", plan: "Planes", review: "Repasos", award: "Ajolote y logros" };
export default function NoticeCenter() {
  const { snapshot, readNotices, readAllNotices, removeNotice } = useApp(), now = useNow(), today = dayOf(now);
  const [kind, setKind] = useState<NoticeKind | "">("");
  const preferences = preferencesOf(snapshot);
  const all = useMemo(() => Object.values(snapshot.notices).filter((notice) => isShown(notice, snapshot) && notice.day >= addDays(today, -KEEP_DAYS)).sort((a, b) => b.day.localeCompare(a.day) || b.time.localeCompare(a.time) || a.id.localeCompare(b.id)), [snapshot, today]);
  const kinds = [...new Set(all.map((notice) => notice.kind))], list = all.filter((notice) => !kind || notice.kind === kind);
  const days = [...new Set(list.map((notice) => notice.day))];
  return (
    <div className="page notices"><h1>Avisos</h1>
      {!preferences.reminders ? <p className="item-ask">Tienes los avisos apagados, así que aquí no llega nada nuevo. <Link href="/configuracion/avisos#avisar">Cambiarlo</Link></p>
        : isSilenced(preferences, now.getTime()) ? <div className="item-ask"><Silence /></div> : null}
      {all.length > 0 && <div className="find">{kinds.length > 1 && <label>Ver <span className="select"><select value={kind} onChange={(event) => setKind(event.target.value as NoticeKind | "")}><option value="">todos</option>{kinds.map((item) => <option key={item} value={item}>{KIND[item]}</option>)}</select></span></label>}
        {unread(snapshot, now.getTime()).length > 0 && <button type="button" className="button" onClick={readAllNotices}>Marcar todos como leídos</button>}</div>}
      {days.map((day) => <section key={day}><h2>{capitalize(relativeDay(day, today))}</h2><ul className="notice-list">{list.filter((notice) => notice.day === day).map((notice) => <Line key={notice.id} notice={notice} fresh={isUnread(notice, snapshot, now.getTime())} href={noticeHref(notice, snapshot)} onRead={() => readNotices([notice.id])} onRemove={() => removeNotice(notice.id)} />)}</ul></section>)}
      {!list.length && <p className="empty">{kind ? "De esta clase no hay ninguno." : "No hay avisos. Cuando te recuerde algo, también quedará aquí."}</p>}
      <p className="muted">Se borran solos a los {KEEP_DAYS} días. <Link href="/configuracion/avisos">Elegir qué te aviso</Link></p>
    </div>
  );
}
function Line({ notice, fresh, href, onRead, onRemove }: { notice: Notice; fresh: boolean; href: string | null; onRead: () => void; onRemove: () => void }) {
  const state = [clock(notice.time), KIND[notice.kind], fresh && "Sin leer", notice.missed && "Mientras no estabas"].filter(Boolean).join(". ");
  return <li data-unread={fresh || undefined}><div>{href ? <Link href={href} onClick={onRead}>{notice.text}</Link> : <span>{notice.recordId ? "Era sobre algo que ya no tienes." : notice.text}</span>}<small>{state}</small></div>
    <span className="row-tools">{fresh && <button type="button" className="button quiet" aria-label={`Marcar como leído «${notice.text}»`} onClick={onRead}>Marcar leído</button>}<button type="button" className="button quiet icon-only" aria-label={`Quitar «${notice.text}»`} onClick={onRemove}><X size={18} aria-hidden /></button></span></li>;
}
