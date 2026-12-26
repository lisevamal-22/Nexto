import { useEffect, useRef, useState, type PointerEvent } from "react";

export interface Heart { id: number; x: number; y: number; size: number; drift: number; tone: number }
interface Stroke { hearts: Heart[]; side: "left" | "right" | null }
/** How far a hand goes before it counts as a caress, and how long each thing lasts. */
const FAR = { mouse: 34, touch: 16 }, APART = 150, HEART = 1500, REST = 900, MOST = 6;
let made = 0;

/**
 * A caress: the mouse passing over, or the finger sliding across. It gives nothing and is not recorded: it is only between the two.
 * A finger going up or down is moving the page, so only what it goes sideways counts.
 */
export function useStroke() {
  const [{ hearts, side }, set] = useState<Stroke>({ hearts: [], side: null });
  const hand = useRef<{ x: number; y: number; far: number } | null>(null), before = useRef(0), rest = useRef<ReturnType<typeof setTimeout>>(undefined), timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => { const all = timers.current; return () => { clearTimeout(rest.current); for (const timer of all) clearTimeout(timer); }; }, []);
  const move = (event: PointerEvent<HTMLElement>) => {
    const touch = event.pointerType === "touch", at = hand.current, { clientX: x, clientY: y } = event;
    if (!at) { hand.current = { x, y, far: 0 }; return; }
    const far = at.far + (touch ? Math.abs(x - at.x) : Math.hypot(x - at.x, y - at.y)), now = performance.now();
    hand.current = { x, y, far };
    if (far < (touch ? FAR.touch : FAR.mouse) || now - before.current < APART) return;
    hand.current.far = 0; before.current = now;
    const box = event.currentTarget.getBoundingClientRect(), id = ++made, left = ((x - box.left) / box.width) * 100, top = ((y - box.top) / box.height) * 100;
    const heart = { id, x: Math.min(92, Math.max(8, left)), y: Math.min(80, Math.max(12, top)), size: 11 + (id * 5) % 6, drift: ((id * 7) % 5) - 2, tone: id % 3 };
    set((last) => ({ hearts: [...last.hearts, heart].slice(-MOST), side: left < 50 ? "left" : "right" }));
    const timer = setTimeout(() => { timers.current.delete(timer); set((last) => ({ ...last, hearts: last.hearts.filter((item) => item.id !== id) })); }, HEART);
    timers.current.add(timer);
    clearTimeout(rest.current); rest.current = setTimeout(() => set((last) => ({ ...last, side: null })), REST);
  };
  const away = () => { hand.current = null; };
  return { hearts, side, hand: { onPointerMove: move, onPointerLeave: away, onPointerCancel: away, onPointerUp: away } };
}
