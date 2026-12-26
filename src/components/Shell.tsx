"use client";
import { BarChart3, Bell, BellOff, CalendarDays, CheckSquare2, House, Menu, PenLine, Repeat2, Shell as ShellIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { recordError } from "@/data/errors";
import { canUndo } from "@/domain/changes";
import { preferencesOf, useApp } from "@/state/app-store";
import { CompanionEffects, NewsPanel, useNews } from "./companion/News";
import { isSilenced, unread } from "@/domain/notices";
import { AccountDoor } from "./AccountDoor";
import { Avatar } from "./Avatar";
import { OpenFailed } from "./Failed";
import { Notices } from "./Notices";
import { useNow } from "./useNow";

const SECTIONS = [
  { href: "/", label: "Inicio", icon: House },
  { href: "/desbloquear", label: "Desbloquear", icon: PenLine },
  { href: "/tareas", label: "Tareas", icon: CheckSquare2 },
  { href: "/calendario", label: "Calendario", icon: CalendarDays },
  { href: "/habitos", label: "Hábitos", icon: Repeat2 },
  { href: "/analisis", label: "Análisis", icon: BarChart3 },
  { href: "/ajolote", label: "Ajolote", icon: ShellIcon },
];
const MOBILE = ["/", "/tareas", "/desbloquear", "/habitos"].map((href) => SECTIONS.find((section) => section.href === href)!);
const MORE = SECTIONS.filter((section) => !MOBILE.includes(section));

/** The light behind each section: three pictures, some seen from the other side. Wide folds where one arrives; almost none where there is a lot to read. */
const LIGHTS: [string, "azul" | "agua" | "calma", boolean][] = [["/desbloquear", "calma", true], ["/tareas", "azul", true], ["/calendario", "calma", false], ["/habitos", "agua", false], ["/analisis", "agua", true], ["/ajolote", "agua", false], ["/empezar", "azul", false], ["/rescate", "agua", true]];
const lightOf = (path: string) => { const found = path === "/" ? (["", "azul", false] as const) : LIGHTS.find(([start]) => path.startsWith(start)) ?? (["", "calma", false] as const); return [found[1], found[2]] as const; };

/** The first page of a visit is the one the user has chosen. Any other address is respected. */
function useOpening(path: string): boolean {
  const router = useRouter(), status = useApp((state) => state.status), returning = useApp((state) => state.returning), openAt = useApp((state) => preferencesOf(state.snapshot).openAt);
  const [settled, setSettled] = useState(false);
  const wanted = status === "ready" && !settled && path === "/" && openAt !== "/" && !returning && !sessionStorage.getItem("nexto-opened");
  useEffect(() => {
    if (status !== "ready" || settled) return;
    if (wanted) router.replace(openAt);
    sessionStorage.setItem("nexto-opened", "1");
    if (!wanted || path !== "/") setSettled(true);
  }, [status, settled, wanted, openAt, path, router]);
  return wanted;
}
/** What can be seen without having signed in, where there are accounts. */
const OPEN_TO_ALL = ["/cuenta", "/privacidad"];
/** `accounts`: this installation has them, so somebody has to be in before anything is shown. */
export function Shell({ accounts = false, children }: { accounts?: boolean; children: ReactNode }) {
  const path = usePathname();
  const status = useApp((state) => state.status);
  const failure = useApp((state) => state.failure);
  const start = useApp((state) => state.start);
  const opening = useOpening(path);
  const account = useApp((state) => state.account);
  const waiting = accounts && !account.known, shut = accounts && account.known && (account.status === "out" || (account.status === "on" && account.sync === "signin"));
  const free = OPEN_TO_ALL.some((start) => path.startsWith(start)), outside = status !== "failed" && (waiting || shut);
  useEffect(() => void start(), [start]);
  useEffect(() => {
    const failed = (event: ErrorEvent) => recordError(event.error), rejected = (event: PromiseRejectionEvent) => recordError(event.reason);
    addEventListener("error", failed); addEventListener("unhandledrejection", rejected);
    return () => { removeEventListener("error", failed); removeEventListener("unhandledrejection", rejected); };
  }, []);
  // Once open and at rest, the app is kept for when there is no connection.
  useEffect(() => {
    if (status !== "ready" || process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const timer = setTimeout(() => void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(() => navigator.serviceWorker.ready)
      .then(({ active }) => active?.postMessage({ seen: performance.getEntriesByType("resource").map(({ name }) => name).filter((name) => name.includes("/art/")) })).catch(() => {}), 3000);
    return () => clearTimeout(timer);
  }, [status]);
  const focused = path.startsWith("/empezar") || path === "/rescate" || outside;
  const link = ({ href, label, icon: Icon }: (typeof SECTIONS)[number], onClick?: () => void) => (
    <Link key={href} href={href} prefetch onClick={onClick} aria-current={path === href ? "page" : href !== "/" && path.startsWith(`${href}/`) ? "true" : undefined}><Icon size={20} strokeWidth={1.75} aria-hidden /><span>{label}</span></Link>
  );
  const [light, turned] = lightOf(path);
  return (
    <div className={focused ? "shell shell-focused" : "shell"}>
      <div key={`${light}${turned}`} className="light" data-light={light} data-turned={turned || undefined} aria-hidden="true" />
      <a className="skip-link" href="#contenido">Ir al contenido</a>
      {!focused && <><nav className="sidebar" aria-label="Secciones"><div>{SECTIONS.map((section) => link(section))}</div><div><Entrances path={path} /></div></nav><nav className="topbar" aria-label="Avisos y configuración"><Entrances path={path} face={38} /></nav></>}
      <main id="contenido" tabIndex={-1}>
        {status === "ready" && !opening && (!outside || free) ? children : status === "ready" && shut ? <AccountDoor inPlace /> : status === "failed"
          ? <OpenFailed failure={failure ?? "damaged"} />
          : <p className="loading" role="status">Abriendo…</p>}
      </main>
      {!focused && <MobileBar path={path} link={link} />}
      {status === "ready" && !outside && <Notices />}
      {!outside && <CompanionEffects />}
      <ToastView />
    </div>
  );
}

/** The bell and the user's picture. A dot, never a number: how many there are says nothing about what matters. */
function Entrances({ path, face = 24 }: { path: string; face?: number }) {
  const fresh = useApp((state) => state.status === "ready" && unread(state.snapshot, Date.now()).length > 0), now = useNow();
  const silent = useApp((state) => state.status === "ready" && (!preferencesOf(state.snapshot).reminders || isSilenced(preferencesOf(state.snapshot), Math.max(now.getTime(), Date.now()))));
  const Icon = silent ? BellOff : Bell;
  return <>
    <Link href="/avisos" className="bell" aria-current={path === "/avisos" ? "page" : undefined}><i><Icon size={20} strokeWidth={1.75} aria-hidden />{fresh && <b />}</i><span>Avisos{silent && (preferencesOf(useApp.getState().snapshot).reminders ? " en silencio" : " apagados")}{fresh && <span className="sr-only">, hay sin leer</span>}</span></Link>
    <Link href="/configuracion" aria-current={path === "/configuracion" ? "page" : path.startsWith("/configuracion/") ? "true" : undefined}><Avatar size={face} /><span>Configuración</span></Link>
  </>;
}
function MobileBar({ path, link }: { path: string; link: (section: (typeof SECTIONS)[number], onClick?: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, [open]);
  const inMore = MORE.some((section) => section.href === path || path.startsWith(`${section.href}/`));
  return (
    <>
      {open && <><div className="scrim" onClick={() => setOpen(false)} /><nav className="more-sheet" id="mas" aria-label="Más secciones">{MORE.map((section) => link(section, () => setOpen(false)))}</nav></>}
      <nav className="bottom-bar" aria-label="Secciones principales">
        {MOBILE.map((section) => link(section, () => setOpen(false)))}
        <button ref={button} type="button" aria-expanded={open} aria-controls="mas" data-current={inMore || undefined} onClick={() => setOpen(!open)}><Menu size={20} strokeWidth={1.75} aria-hidden /><span>Más</span></button>
      </nav>
    </>
  );
}

function ToastView() {
  const toast = useApp((state) => state.toast);
  const dismiss = useApp((state) => state.dismissToast);
  const undo = useApp((state) => state.undo);
  const configure = useApp((state) => state.configure);
  const undoable = useApp((state) => { const entry = state.log.find((item) => item.id === state.toast?.undo); return !!state.toast?.revert || (!!entry && canUndo(state.snapshot, entry)); });
  const news = useNews();
  const unsaved = useApp((state) => state.unsaved), retry = useApp((state) => state.retrySaving), giveUp = useApp((state) => state.giveUpSaving);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(dismiss, 8000);
    return () => clearTimeout(timer);
  }, [toast, held, dismiss]);
  return (
    <div className="toast-region" role="status" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {unsaved ? <div className="toast"><span>{unsaved.text}</span><button type="button" onClick={retry}>Reintentar</button><button type="button" onClick={giveUp}>Dejarlo</button></div> : news ? <NewsPanel news={news} /> : toast && <div className="toast"><span>{toast.text}</span>{undoable && <button type="button" onClick={() => { if (toast.revert) { configure(toast.revert, "Como estaba antes."); } else undo(toast.undo!); }}>Deshacer</button>}<button type="button" className="icon-only" aria-label="Cerrar aviso" onClick={dismiss}><X size={18} aria-hidden /></button></div>}
    </div>
  );
}
