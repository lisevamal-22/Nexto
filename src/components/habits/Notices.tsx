"use client";
import { X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { dayOf } from "@/domain/dates";
import { logOn, routineDay } from "@/domain/habits";
import { laterOptions, noticesBetween, noticeText, type Notice } from "@/domain/reminders";
import { preferencesOf, useApp } from "@/state/app-store";

const KEY = "nexto-notices";
interface Memory { day: string; shown: string[]; snoozed: Record<string, string> }
function remembered(today: string): Memory {
  try { const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Memory | null; if (saved?.day === today) return saved; } catch { /* Starts clean. */ }
  return { day: today, shown: [], snoozed: {} };
}
const remember = (memory: Memory) => { try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* It could repeat after a reload, nothing worse. */ } };
/** A tab asleep for longer than this did not see the time pass, so it stays quiet about it. */
const LATE = 5 * 60_000;

/** Reminders while the app is open. There is no server, so nothing can arrive with it closed. */
export function Notices() {
  const { snapshot, logHabit, finishRoutine } = useApp();
  const path = usePathname(), router = useRouter();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [later, setLater] = useState(false);
  const last = useRef(new Date());
  const state = useRef({ snapshot, path });
  useEffect(() => { state.current = { snapshot, path }; });
  useEffect(() => {
    const check = () => {
      const now = new Date(), since = new Date(Math.max(last.current.getTime(), now.getTime() - LATE));
      last.current = now;
      const { snapshot: world, path: where } = state.current, preferences = preferencesOf(world), memory = remembered(dayOf(now));
      if (!preferences.reminders || where === "/rescate") return;
      const found = noticesBetween(world, since, now, new Set(memory.shown), memory.snoozed);
      if (!found.length) return;
      for (const { id } of found) delete memory.snoozed[id];
      remember({ ...memory, shown: [...new Set([...memory.shown, ...found.map(({ id }) => id)])] });
      setLater(false);
      setNotices((shown) => [...shown.filter((old) => !found.some(({ id }) => id === old.id)), ...found]);
      if (!document.hidden || !preferences.systemNotices || !("Notification" in window) || Notification.permission !== "granted") return;
      // Some browsers only allow this from a service worker. The notice inside the app is still there.
      try { const system = new Notification("Nexto", { body: preferences.noticeNames ? noticeText(found) : "Hay algo que querías recordar.", tag: "nexto" }); system.onclick = () => { focus(); system.close(); }; } catch { /* See above. */ }
    };
    const timer = setInterval(check, 15_000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, []);

  const today = dayOf(new Date());
  // What gets done meanwhile stops being worth a notice.
  const live = notices.filter(({ id, kind }) => { if (kind === "habit") { const log = logOn(snapshot.habitLogs, id, today); return !!snapshot.habits[id] && log?.state !== "done" && log?.state !== "skipped"; } const routine = snapshot.routines[id]; return !!routine && !routineDay(routine, snapshot, today).closed; });
  if (!live.length || path === "/rescate" || !preferencesOf(snapshot).reminders) return null;
  const [only] = live, one = live.length === 1 ? only! : null;
  const close = () => { setNotices([]); setLater(false); };
  const snooze = (at: string) => { const memory = remembered(today); remember({ ...memory, snoozed: { ...memory.snoozed, ...Object.fromEntries(live.map(({ id }) => [id, at])) } }); close(); };
  const go = () => { router.push(one ? `/empezar/${one.kind === "habit" ? "habito" : "rutina"}/${one.id}` : "/habitos"); close(); };
  return (
    <aside className="reminder" role="status" aria-label="Aviso">
      <p>{noticeText(live)}</p>
      <button type="button" className="button quiet icon-only" aria-label="Cerrar el aviso" onClick={close}><X size={18} aria-hidden /></button>
      {later ? <div className="choices">{laterOptions(new Date()).map(({ label, at }) => <button key={label} type="button" className="button" onClick={() => snooze(at)}>{label}</button>)}</div>
        : <div className="choices"><button type="button" className="button primary" onClick={go}>{one ? "Empezar" : "Ver cuáles"}</button><button type="button" className="button" onClick={() => setLater(true)}>Recordar más tarde</button>
          {one && !one.treatment && <button type="button" className="button quiet" onClick={() => { if (one.kind === "habit") logHabit(one.id, { do: "skip" }); else finishRoutine(one.id); close(); }}>Hoy no</button>}</div>}
      {later && <small>Solo si Nexto sigue abierto.</small>}
    </aside>
  );
}
