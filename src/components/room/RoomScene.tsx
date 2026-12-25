"use client";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import type { Mood } from "@/domain/companion";
import type { RoomItems } from "@/domain/room";
import art from "../art.json";
import { artOf, Axolotl, useOffscreenPause, type Pose } from "../Axolotl";

type Hour = "dawn" | "day" | "dusk" | "night";
export const partOf = (hour: number): Hour => (hour >= 22 || hour < 7 ? "night" : hour < 9 ? "dawn" : hour >= 19 ? "dusk" : "day");
/** How much of the red, green and blue is left at each hour. What is seen outside already has its own light. */
const LIGHT = { dawn: [0.94, 0.93, 0.97], day: [1, 1, 1], dusk: [0.79, 0.81, 0.92], night: [0.54, 0.66, 0.81], lamp: [0.66, 0.77, 0.87] } as const;
type Spot = "rug" | "toy" | "bed";
const WALK = 2600;

/** It goes from one place to another in little hops, looking where it goes. */
function useSpot(wanted: Spot) {
  const [spot, setSpot] = useState(wanted), [walk, setWalk] = useState<Pose>();
  const before = useRef(wanted);
  useEffect(() => {
    const from = before.current; before.current = wanted; setSpot(wanted);
    // To bed it does not walk: it is there once it falls asleep.
    if (from === wanted || from === "bed" || wanted === "bed" || document.documentElement.dataset.motion !== "all") return setWalk(undefined);
    setWalk(wanted === "toy" ? "right" : "left");
    const timer = setTimeout(() => setWalk(undefined), WALK);
    return () => clearTimeout(timer);
  }, [wanted]);
  return { spot, walk };
}

/** Its home. Each thing is an image with its own shadow, rendered in its place, so any mixture goes together. */
export function RoomScene({ items, mood, hour, tall, label }: { items: RoomItems; mood: Mood; hour: number; tall: boolean; label: string }) {
  const ref = useOffscreenPause<HTMLDivElement>();
  const which = tall ? "tall" : "wide", plan = art[which], boxes = plan.items as Record<string, number[]>, part = partOf(hour);
  const asleep = mood === "asleep", { spot, walk } = useSpot(asleep ? "bed" : mood === "playful" && items.toy ? "toy" : "rug");
  const [l, s] = tall ? [1000, 620] : [1700, 880], full = tall ? "(max-width: 760px) 100vw, 640px" : "(max-width: 1400px) 78vw, 1100px";
  const thing = (id: string | null, className = "") => {
    const box = id && boxes[id];
    if (!box) return null;
    const share = box[2]! / 100, src = (size: string) => artOf(`casa/${which}-${id}-${size}`);
    return <img key={`${which}-${id}`} className={`rm-thing ${className}`} alt="" draggable={false} decoding="async" style={at(box)} src={src("s")} srcSet={`${src("s")} ${Math.round(s! * share)}w, ${src("l")} ${Math.round(l! * share)}w`} sizes={full.replace(/(\d+)(vw|px)(?=,|$)/g, (_, size, unit) => `${(size * share).toFixed(1)}${unit}`)} />;
  };
  const [x, y, w] = plan.pet[spot] as [number, number, number];
  const pet = <div className="rm-pet" data-spot={spot} data-walking={walk ? "" : undefined} style={{ width: `${w}%`, transform: `translate(${(x / w) * 100}%, ${(y / w) * (tall ? 125 : 53.333)}%)` }}><Axolotl mood={mood} walk={walk} sizes={tall ? "50vw" : "340px"} /></div>;
  const lit = items.light === "farolillo" || items.light === "guirnalda";
  const id = useId(), light = part === "day" ? undefined : { filter: `url("#${id}")` };
  return (
    <div ref={ref} className="room" role="img" aria-label={label} data-part={part} data-shape={which} data-light={lit ? items.light : undefined}>
      <img className="rm-view" alt="" decoding="async" style={at(plan.view)} src={artOf(`casa/view-${part}`)} />
      {part !== "day" && <svg className="rm-light" width="0" height="0" aria-hidden="true"><filter id={id} colorInterpolationFilters="sRGB"><feColorMatrix values={LIGHT[lit && part === "night" ? "lamp" : part].map((share, row) => [0, 1, 2, 3, 4].map((column) => (column === row ? share : 0)).join(" ")).join(" ") + " 0 0 0 1 0"} /></filter></svg>}
      {/* What is still, and what moves in front of it. Apart, so that moving does not draw the wall again. */}
      <div className="rm-all" style={light}>
        {thing(items.wall ?? "pared-crema")}
        {items.light === "luz-dia" && <span className="rm-beam" />}
        {thing(items.object)}{thing(items.rug)}
        {items.plant !== "planta-colgante" && thing(items.plant)}
        {thing(items.bed)}
      </div>
      <div className="rm-all" style={light}>
        {items.plant === "planta-colgante" && thing(items.plant, "rm-hang")}
        {asleep && pet}{thing(`${items.bed}-delante`)}
        {thing(items.cushion)}{!asleep && pet}
        {thing(items.toy, spot === "toy" && !walk ? "rm-toy rm-played" : "rm-toy")}{thing("hojas", "rm-near")}
      </div>
      {lit && <>{thing(items.light, "rm-lamp")}<span className="rm-glow" style={items.light === "farolillo" ? { left: `${plan.lamp[0]}%`, top: `${plan.lamp[1]}%` } : undefined} /></>}
    </div>
  );
}
const at = ([x, y, w, h]: number[]): CSSProperties => ({ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` });
