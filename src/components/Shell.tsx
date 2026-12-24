"use client";
import { BarChart3, CalendarDays, CheckSquare2, House, Menu, PenLine, Repeat2, Settings2, Shell as ShellIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { canUndo } from "@/domain/changes";
import { useApp } from "@/state/app-store";
import { CompanionEffects, NewsPanel, useNews } from "./companion/News";
import { Notices } from "./habits/Notices";

const SECTIONS = [
  { href: "/", label: "Inicio", icon: House },
  { href: "/desbloquear", label: "Desbloquear", icon: PenLine },
  { href: "/tareas", label: "Tareas", icon: CheckSquare2 },
  { href: "/calendario", label: "Calendario", icon: CalendarDays },
  { href: "/habitos", label: "Hábitos", icon: Repeat2 },
  { href: "/analisis", label: "Análisis", icon: BarChart3 },
  { href: "/ajolote", label: "Ajolote", icon: ShellIcon },
];
const SETTINGS = { href: "/ajustes", label: "Ajustes", icon: Settings2 };
const MOBILE = ["/", "/tareas", "/desbloquear", "/habitos"].map((href) => SECTIONS.find((section) => section.href === href)!);
const MORE = [...SECTIONS.filter((section) => !MOBILE.includes(section)), SETTINGS];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const status = useApp((state) => state.status);
  const start = useApp((state) => state.start);
  useEffect(() => void start(), [start]);
  const focused = path.startsWith("/empezar") || path === "/rescate";
  const link = ({ href, label, icon: Icon }: (typeof SECTIONS)[number], onClick?: () => void) => (
    <Link key={href} href={href} onClick={onClick} aria-current={path === href ? "page" : href !== "/" && path.startsWith(`${href}/`) ? "true" : undefined}><Icon size={20} strokeWidth={1.75} aria-hidden /><span>{label}</span></Link>
  );
  return (
    <div className={focused ? "shell shell-focused" : "shell"}>
      <a className="skip-link" href="#contenido">Ir al contenido</a>
      {!focused && <nav className="sidebar" aria-label="Secciones"><div>{SECTIONS.map((section) => link(section))}</div><div>{link(SETTINGS)}</div></nav>}
      <main id="contenido" tabIndex={-1}>
        {status === "ready" ? children : status === "failed"
          ? <div className="page notice"><h1>No puedo abrir tus datos</h1><p>Este navegador no deja guardar información, algo habitual en ventanas privadas. Prueba en una ventana normal.</p></div>
          : <p className="loading" role="status">Abriendo…</p>}
      </main>
      {!focused && <MobileBar path={path} link={link} />}
      {status === "ready" && <Notices />}
      <CompanionEffects />
      <ToastView />
    </div>
  );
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
  const undoable = useApp((state) => { const entry = state.log.find((item) => item.id === state.toast?.undo); return !!entry && canUndo(state.snapshot, entry); });
  const news = useNews();
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(dismiss, 8000);
    return () => clearTimeout(timer);
  }, [toast, held, dismiss]);
  return (
    <div className="toast-region" role="status" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {news ? <NewsPanel news={news} /> : toast && <div className="toast"><span>{toast.text}</span>{undoable && <button type="button" onClick={() => undo(toast.undo!)}>Deshacer</button>}<button type="button" className="icon-only" aria-label="Cerrar aviso" onClick={dismiss}><X size={18} aria-hidden /></button></div>}
    </div>
  );
}
