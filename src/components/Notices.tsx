"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { clock } from "@/domain/dates";
import { isTreatment } from "@/domain/habits";
import { decide, isLive, laterOptions, nameIn, NEUTRAL, noticeFrom, noticeHref, noticeText } from "@/domain/notices";
import { isSensitive } from "@/domain/safety";
import { hrefOf } from "@/domain/settings";
import { preferencesOf, useApp } from "@/state/app-store";
import { useWriting } from "./companion/Companion";

const KEY = "nexto-seen", EVERY = 15_000;
/** Shared by all tabs: when one of them last looked, what waits for a better moment, and until when the user is busy. */
interface Seen { at: number; waiting: string[]; busyUntil: number }
function readSeen(now: number): Seen {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Seen | null;
    if (saved && typeof saved.at === "number") return { at: Math.min(saved.at, now), waiting: Array.isArray(saved.waiting) ? saved.waiting : [], busyUntil: saved.busyUntil || 0 };
  } catch { /* Starts now. */ }
  return { at: now, waiting: [], busyUntil: 0 };
}
const writeSeen = (seen: Seen) => { try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* What was given is in the database, so nothing repeats. */ } };

/** Notices while the app is open. There is no server, so nothing can arrive with it closed. */
export function Notices() {
  const { snapshot, logHabit, finishRoutine, giveNotices, readNotices, snoozeNotices } = useApp();
  const path = usePathname(), router = useRouter(), writing = useWriting();
  const [shown, setShown] = useState<string[]>([]), [later, setLater] = useState(false), [first, setFirst] = useState(false);
  const state = useRef({ snapshot, path, writing });
  useEffect(() => { state.current = { snapshot, path, writing }; });
  useEffect(() => {
    let looking = false;
    const check = async () => {
      if (looking) return;
      looking = true;
      try {
        const now = Date.now(), seen = readSeen(now), { snapshot: world, path: where, writing: typing } = state.current;
        const own = !document.hidden && (where.startsWith("/empezar") || where === "/rescate" || typing || isSensitive(world, new Date(now)));
        const busy = own || now < seen.busyUntil;
        const { pop, center, wait } = decide(world, seen.at, now, { busy, waiting: new Set(seen.waiting) });
        const given = !pop.length && !center.length ? [] : await giveNotices([...pop.map((due) => noticeFrom(due, new Date(now), { shown: true })), ...center.map((due) => noticeFrom(due, new Date(now), { missed: due.missed }))]);
        // Only once they are saved: closing the page in between must not lose any. Another tab cannot repeat them, they have the same id.
        writeSeen({ at: now, waiting: wait.map(({ id }) => id), busyUntil: own ? now + EVERY * 2 : document.hidden ? seen.busyUntil : 0 });
        const fresh = given.filter((notice) => notice.shown);
        if (!fresh.length) return;
        setLater(false);
        setFirst(!preferencesOf(world).offers.includes("quiet") && !Object.values(world.notices).some((notice) => notice.shown));
        setShown((old) => [...old, ...fresh.map(({ id }) => id)]);
        const preferences = preferencesOf(world);
        if (!document.hidden || !preferences.systemNotices || !("Notification" in window) || Notification.permission !== "granted") return;
        // Some browsers only allow this from a service worker. The notice inside the app is still there.
        try { const system = new Notification("Nexto", { body: preferences.noticeNames ? noticeText(fresh.map((notice) => ({ text: notice.text, name: nameIn(notice, state.current.snapshot) }))) : NEUTRAL, tag: "nexto" }); system.onclick = () => { focus(); system.close(); }; } catch { /* See above. */ }
      } finally { looking = false; }
    };
    const run = () => void check();
    const timer = setInterval(run, EVERY), soon = setTimeout(run, 400);
    document.addEventListener("visibilitychange", run);
    return () => { clearInterval(timer); clearTimeout(soon); document.removeEventListener("visibilitychange", run); };
  }, [giveNotices]);

  // What gets done, moved or deleted meanwhile stops being worth a notice.
  const live = shown.flatMap((id) => snapshot.notices[id] ?? []).filter((notice) => !notice.read && !notice.removed && isLive(notice, snapshot, Date.now()));
  if (!live.length || !preferencesOf(snapshot).reminders) return null;
  const one = live.length === 1 ? live[0]! : null, ids = live.map(({ id }) => id);
  const treatment = one?.of === "habit" && isTreatment(snapshot.habits[one.recordId!]?.name ?? "");
  // Something else can take its place while the user is in the middle of a task or in rescue mode.
  if ((path.startsWith("/empezar") || path === "/rescate") && !live.some((notice) => notice.of === "habit" && isTreatment(snapshot.habits[notice.recordId!]?.name ?? ""))) return null;
  const close = () => { readNotices(ids); setShown([]); setLater(false); setFirst(false); };
  const go = () => {
    close();
    if (!one) return router.push("/avisos");
    if (one.of === "habit" || one.of === "routine") return router.push(`/empezar/${one.of === "habit" ? "habito" : "rutina"}/${one.recordId}`);
    router.push(one.of === "task" && one.kind !== "appointment" && one.kind !== "deadline" ? `/empezar/${one.recordId}` : noticeHref(one, snapshot) ?? "/avisos");
  };
  const label = !one ? "Ver cuáles" : one.kind === "appointment" || one.kind === "deadline" ? "Abrirla" : one.of === "review" ? "Hacerlo ahora" : "Empezar";
  return (
    <aside className="reminder" role="status" aria-label="Aviso">
      <p>{noticeText(live.map((notice) => ({ text: notice.text, name: nameIn(notice, snapshot) })))}</p>
      <button type="button" className="button quiet icon-only" aria-label="Cerrar el aviso" onClick={close}><X size={18} aria-hidden /></button>
      {later ? <div className="choices">{laterOptions(new Date()).map(({ label: text, at }) => <button key={text} type="button" className="button" onClick={() => { snoozeNotices(ids, at); setShown([]); setLater(false); }}>{text}</button>)}</div>
        : <div className="choices"><button type="button" className="button primary" onClick={go}>{label}</button>{one?.of === "review" ? <button type="button" className="button" onClick={close}>Esta vez no</button> : <button type="button" className="button" onClick={() => setLater(true)}>Recordar más tarde</button>}
          {one && !treatment && (one.of === "habit" || one.of === "routine") && <button type="button" className="button quiet" onClick={() => { if (one.of === "habit") logHabit(one.recordId!, { do: "skip" }); else finishRoutine(one.recordId!); close(); }}>Hoy no</button>}</div>}
      {later && <small>Solo si Nexto sigue abierto.</small>}
      {first && !later && <small>De {clock(preferencesOf(snapshot).quietStart)} a {clock(preferencesOf(snapshot).quietEnd)} no te aviso. <Link href={hrefOf("tranquilo")} onClick={close}>Cambiarlo</Link></small>}
    </aside>
  );
}
