"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Mood } from "@/domain/companion";
import art from "./art.json";
import { useStroke } from "./stroke";

/** Each mood is an image of the same model. Sleeping has two, and it also walks to either side. */
export type Pose = keyof typeof art.pet;
const LAYERS = ["shadow", "tail", "body", "lids", "gills-l", "gills-r"] as const;
const FADE = 420, DROWSY = 5000;
export const artOf = (name: string) => `/art/${name}.webp?v=${art.version}`;

/** Movement stops while it is out of view, so a page left open costs nothing. */
export function useOffscreenPause<T extends Element>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => node.toggleAttribute("data-still", !entry!.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return ref;
}
const moves = () => typeof document !== "undefined" && document.documentElement.dataset.motion !== "none";

/** Before sleeping its eyes close little by little. If nothing moves, it is simply asleep. */
function usePose(mood: Mood, walk?: Pose): Pose {
  const [settled, setSettled] = useState(true), before = useRef(mood);
  useEffect(() => {
    if (before.current === mood) return;
    before.current = mood;
    if (mood !== "asleep" || !moves()) return setSettled(true);
    setSettled(false);
    const timer = setTimeout(() => setSettled(true), DROWSY);
    return () => clearTimeout(timer);
  }, [mood]);
  return walk ?? (mood === "asleep" && !settled ? "drowsy" : mood);
}

function Layers({ pose, sizes, onReady }: { pose: Pose; sizes: string; onReady?: () => void }) {
  const boxes = art.pet[pose] as Partial<Record<(typeof LAYERS)[number], number[]>>, own = LAYERS.filter((layer) => boxes[layer]);
  const left = useRef(own.length);
  const done = () => { left.current -= 1; if (left.current === 0) onReady?.(); };
  return own.map((layer) => { const [x, y, w] = boxes[layer]!; return (
    <img key={layer} className={`ax-${layer}`} alt="" draggable={false} decoding="async" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }} onLoad={done}
      src={artOf(`${pose}-${layer}-s`)} srcSet={`${artOf(`${pose}-${layer}-s`)} 300w, ${artOf(`${pose}-${layer}-l`)} 580w`} sizes={sizes} />); });
}

/** The axolotl: images of one 3D model in layers, moved a little by the browser. A new pose waits until it has arrived whole; meanwhile the last one stays. */
export function Axolotl({ mood = "calm", className = "", sizes = "146px", walk }: { mood?: Mood; className?: string; sizes?: string; walk?: Pose }) {
  const ref = useOffscreenPause<HTMLSpanElement>(), wanted = usePose(mood, walk), { hearts, side, hand } = useStroke();
  const [shown, setShown] = useState<Pose>(wanted), [last, setLast] = useState<Pose | null>(null);
  const arrive = () => { setLast(moves() ? shown : null); setShown(wanted); };
  useEffect(() => { if (!last) return; const timer = setTimeout(() => setLast(null), FADE); return () => clearTimeout(timer); }, [last, shown]);
  const poses = [...new Set([last, shown, wanted])].filter((pose): pose is Pose => !!pose);
  return (
    <span ref={ref} className={`axolotl ax-${mood} ${className}`} aria-hidden="true" data-stroked={side ?? undefined} {...hand}>
      {poses.map((pose) => <span key={pose} className="ax-pose" data-pose={pose} data-state={pose === shown ? "here" : pose === last ? "leaving" : "coming"}><span className="ax-act"><Layers pose={pose} sizes={sizes} onReady={pose === wanted && pose !== shown ? arrive : undefined} /></span></span>)}
      {hearts.map(({ id, x, y, size, drift, tone }) => <svg key={id} className="ax-heart" data-tone={tone} viewBox="0 0 24 22" style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, "--drift": `${drift * 12}%` } as CSSProperties}><path d="M12 21C5 16 1 12 1 7a5.6 5.6 0 0 1 11-1.7A5.6 5.6 0 0 1 23 7c0 5-4 9-11 14Z" /></svg>)}
    </span>
  );
}
