"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { achievementOf } from "@/domain/achievements";
import { canUndo } from "@/domain/changes";
import { achievementId, LEVELS, levelId } from "@/domain/recognition";
import { achievementItem, levelItems } from "@/domain/room";
import { isSensitive } from "@/domain/safety";
import { preferencesOf, useApp } from "@/state/app-store";
import { Companion, useMedia, useWriting } from "./Companion";
import { playDone } from "./sound";

const and = new Intl.ListFormat("es-ES");
const FINISHED = new Set(["task", "routine", "project", "level", "achievement"]);

/** Applies how much may move and plays the sound, if the user wants any. It draws nothing. */
export function CompanionEffects() {
  const { motion, sound } = preferencesOf(useApp((state) => state.snapshot));
  const moment = useApp((state) => state.moment), reduced = useMedia("(prefers-reduced-motion: reduce)");
  useEffect(() => { document.documentElement.dataset.motion = reduced ? "none" : motion; }, [motion, reduced]);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!moment || moment.id === last.current) return;
    last.current = moment.id;
    if (sound && FINISHED.has(moment.what)) playDone();
  }, [moment, sound]);
  return null;
}

/** What is worth a small panel right now, or null while the user is busy with something else. */
export function useNews() {
  const news = useApp((state) => state.news), snapshot = useApp((state) => state.snapshot), returning = useApp((state) => state.returning);
  const path = usePathname(), writing = useWriting();
  return useMemo(() => {
    if (!news || writing || returning || path.startsWith("/empezar") || path === "/rescate" || isSensitive(snapshot, new Date())) return null;
    const { points } = preferencesOf(snapshot);
    // Whatever has been undone or hidden meanwhile is no longer news.
    const level = points && news.level && snapshot.rewards[levelId(news.level)] ? news.level : null;
    const achievements = points ? news.achievements.filter((id) => snapshot.rewards[achievementId(id)]) : [];
    return level || achievements.length || news.project ? { ...news, level, achievements } : null;
  }, [news, writing, returning, path, snapshot]);
}

export function NewsPanel({ news }: { news: NonNullable<ReturnType<typeof useNews>> }) {
  const dismiss = useApp((state) => state.dismissNews), undo = useApp((state) => state.undo);
  const undoable = useApp((state) => { const entry = state.log.find((item) => item.id === news.undo); return !!entry && canUndo(state.snapshot, entry); });
  const [held, setHeld] = useState(false);
  useEffect(() => { if (held) return; const timer = setTimeout(dismiss, 10_000); return () => clearTimeout(timer); }, [news.id, held, dismiss]);
  const names = news.achievements.map((id) => achievementOf(id)!.name);
  const title = news.level ? LEVELS[news.level - 1]!.name : names.length ? names[0]! : "Proyecto terminado";
  const kind = news.level ? `Nivel ${news.level}` : names.length ? "Logro" : "";
  const rest = news.level ? names : names.slice(1);
  const items = [...(news.level ? levelItems(news.level) : []), ...news.achievements.flatMap((id) => achievementItem(id) ?? [])].map((item) => item.text);
  const also = [news.project && (news.level || names.length) ? "Has terminado un proyecto." : "", !news.level && names.length ? achievementOf(news.achievements[0]!)!.text : "", rest.length ? `También: ${and.format(rest)}.` : "", items.length ? `Para su cuarto: ${and.format(items)}.` : "", !news.level && !names.length ? "Lo has llevado hasta el final." : ""].filter(Boolean).join(" ");
  return (
    <div className="news" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <Companion place="petDone" moment={news.level ? "level" : names.length ? "achievement" : "project"} />
      <div><p className="news-title">{kind && <small>{kind}</small>}<strong>{title}</strong></p><p>{also}</p>
        <p className="news-actions">{(news.level || names.length > 0) && <Link href="/ajolote" onClick={dismiss}>{items.length ? "Ver su cuarto" : "Verlo"}</Link>}{undoable && <button type="button" onClick={() => { dismiss(); undo(news.undo!); }}>Deshacer</button>}</p></div>
      <button type="button" className="icon-only" aria-label="Cerrar aviso" onClick={dismiss}><X size={18} aria-hidden /></button>
    </div>
  );
}
