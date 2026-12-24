"use client";
import { useId } from "react";
import type { Mood } from "@/domain/companion";
import type { RoomItems } from "@/domain/room";
import { AxolotlFigure, useOffscreenPause } from "../Axolotl";
import { BEDS, garland, HANGING_PLANT, LANTERN, OBJECTS, PLANTS, RUGS, TOYS } from "./Items";

/** Where things go. On a phone the room is put together again, not shrunk. */
const WIDE = { width: 1200, height: 610, floor: 418, window: [150, 78, 216, 240], shelf: [862, 252, 200], rug: [424, 524, 0.94], bed: [872, 540, 1], plant: [1106, 492, 0.96], bowl: [1102, 584, 1], hanging: [1108, 0, 1], object: [862, 1], toy: [112, 572, 1], lamp: [628, 0, 1], pet: [236, 270, 1.12] } as const;
const TALL = { width: 640, height: 760, floor: 500, window: [44, 92, 168, 196], shelf: [446, 286, 170], rug: [306, 672, 0.96], bed: [430, 610, 0.86], plant: [96, 548, 0.86], bowl: [92, 556, 0.86], hanging: [566, 0, 0.9], object: [446, 1], toy: [70, 738, 0.9], lamp: [300, 0, 0.9], pet: [128, 438, 1.06] } as const;

type Hour = "dawn" | "day" | "dusk" | "night";
export const partOf = (hour: number): Hour => (hour >= 22 || hour < 7 ? "night" : hour < 9 ? "dawn" : hour >= 19 ? "dusk" : "day");

export function Wall({ id, width, floor }: { id: string; width: number; floor: number }) {
  if (id === "pared-lago") return (
    <><rect className="rm-wall-lake" width={width} height={floor} />
      <path className="rm-hill-far" d={`M0 ${floor - 120}C${width * 0.12} ${floor - 210} ${width * 0.24} ${floor - 190} ${width * 0.36} ${floor - 130}C${width * 0.5} ${floor - 220} ${width * 0.66} ${floor - 210} ${width * 0.78} ${floor - 134}C${width * 0.88} ${floor - 180} ${width * 0.95} ${floor - 170} ${width} ${floor - 150}V${floor}H0Z`} />
      <path className="rm-hill" d={`M0 ${floor - 90}C${width * 0.2} ${floor - 140} ${width * 0.34} ${floor - 100} ${width * 0.52} ${floor - 104}C${width * 0.7} ${floor - 108} ${width * 0.84} ${floor - 134} ${width} ${floor - 96}V${floor}H0Z`} />
      <rect className="rm-lake" y={floor - 74} width={width} height="74" />
      <path className="rm-ripple" d={[0.06, 0.2, 0.42, 0.55, 0.9].map((at, index) => `M${width * at} ${floor - (index % 2 ? 26 : 48)}h${width * 0.07}`).join("")} /></>
  );
  return (
    <><rect className={{ "pared-azul": "rm-wall-blue", "pared-noche": "rm-wall-night" }[id] ?? "rm-wall-cream"} width={width} height={floor} />
      {id === "pared-azul" && <path className="rm-panel" d={`M0 ${floor - 128}H${width}`} />}
      {id === "pared-crema" && <path className="rm-panel" d={Array.from({ length: 5 }, (_, index) => `M${width * (index + 1) / 6} 0V${floor}`).join("")} />}
      {id === "pared-noche" && <g className="rm-stars">{[[0.05, 0.16], [0.11, 0.62], [0.34, 0.12], [0.38, 0.4], [0.46, 0.22], [0.53, 0.52], [0.6, 0.34], [0.66, 0.12], [0.82, 0.14], [0.95, 0.4], [0.9, 0.24], [0.7, 0.72], [0.43, 0.7]].map(([x, y], index) => <circle key={index} cx={width * x!} cy={floor * y!} r={index % 3 ? 2.4 : 3.8} />)}</g>}</>
  );
}

function Window({ box: [x, y, width, height], part, clip }: { box: readonly [number, number, number, number]; part: Hour; clip: string }) {
  const middle = x + width / 2, sill = y + height;
  return (
    <g>
      <clipPath id={clip}><path d={`M${x} ${sill}V${y + width / 2}A${width / 2} ${width / 2} 0 0 1 ${x + width} ${y + width / 2}V${sill}Z`} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect className={`rm-sky-${part}`} x={x} y={y} width={width} height={height} />
        {part === "night" ? <><circle className="rm-moon" cx={x + width * 0.7} cy={y + height * 0.3} r="17" /><g className="rm-stars">{[[0.3, 0.32], [0.42, 0.18], [0.22, 0.52], [0.62, 0.56], [0.84, 0.5]].map(([a, b], index) => <circle key={index} cx={x + width * a!} cy={y + height * b!} r="2" />)}</g></> : <circle className="rm-sun" cx={x + width * (part === "dusk" ? 0.28 : 0.72)} cy={y + height * (part === "day" ? 0.3 : 0.62)} r="18" />}
        <path className={`rm-land-${part === "night" ? "night" : "day"}`} d={`M${x} ${sill - 44}C${x + width * 0.3} ${sill - 88} ${x + width * 0.55} ${sill - 40} ${x + width} ${sill - 66}V${sill}H${x}Z`} />
      </g>
      <path className="rm-frame" d={`M${x} ${sill}V${y + width / 2}A${width / 2} ${width / 2} 0 0 1 ${x + width} ${y + width / 2}V${sill}ZM${middle} ${y}V${sill}M${x} ${y + height * 0.58}H${x + width}`} />
      <path className="rm-paper" d={`M${x - 14} ${sill}h${width + 28}v14h-${width + 28}z`} />
    </g>
  );
}

const place = ([x, y, size]: readonly [number, number, number]) => `translate(${x} ${y}) scale(${size})`;

export function RoomScene({ items, mood, hour, tall, label }: { items: RoomItems; mood: Mood; hour: number; tall: boolean; label: string }) {
  const ref = useOffscreenPause<SVGSVGElement>();
  const id = useId();
  const at = tall ? TALL : WIDE;
  const part = partOf(hour), night = part === "night", dark = night || part === "dusk";
  const bed = BEDS[items.bed ?? ""] ?? BEDS["cama-cojin"]!, asleep = mood === "asleep";
  const lights = garland(at.width);
  const [wx, wy, ww, wh] = at.window;
  const beam = `M${wx + 50} ${at.floor}H${wx + ww + 66}L${wx + ww + 190} ${at.height}H${wx + 130}Z`;
  // The bowl is low, so it goes in front of the bed. Taller plants stay behind.
  const plant = items.plant && PLANTS[items.plant] && <g transform={place(items.plant === "nenufar" ? at.bowl : at.plant)}><ellipse className="rm-shadow" cx="4" cy="-2" rx="58" ry="8" />{PLANTS[items.plant]}</g>;
  const lit = items.light === "farolillo" || items.light === "guirnalda";
  return (
    <svg ref={ref} viewBox={`0 0 ${at.width} ${at.height}`} className="room" role="img" aria-label={label} data-part={part}>
      <defs><radialGradient id={`${id}g`}><stop offset="0" stopColor="#f6dfae" stopOpacity=".5" /><stop offset=".5" stopColor="#f6dfae" stopOpacity=".16" /><stop offset="1" stopColor="#f6dfae" stopOpacity="0" /></radialGradient></defs>
      <Wall id={items.wall ?? "pared-crema"} width={at.width} floor={at.floor} />
      <rect className="rm-floor" y={at.floor} width={at.width} height={at.height - at.floor} />
      <path className="rm-boards" d={[0.34, 0.7].map((y) => `M0 ${at.floor + (at.height - at.floor) * y}H${at.width}`).join("")} />
      <path className="rm-skirting" d={`M0 ${at.floor - 14}H${at.width}V${at.floor}H0Z`} />
      <Window box={at.window} part={part} clip={`${id}w`} />
      {items.light === "luz-dia" && !night && <path className="rm-beam" d={beam} />}
      <path className="rm-shelf" d={`M${at.shelf[0] - at.shelf[2] / 2} ${at.shelf[1]}h${at.shelf[2]}v13h-${at.shelf[2]}zM${at.shelf[0] - at.shelf[2] / 2 + 24} ${at.shelf[1] + 13}v16M${at.shelf[0] + at.shelf[2] / 2 - 24} ${at.shelf[1] + 13}v16`} />
      {items.object && <g transform={place([at.object[0], at.shelf[1], at.object[1]])}>{OBJECTS[items.object]}</g>}
      {items.light === "farolillo" && <g transform={place(at.lamp)}><g className="rm-swing">{LANTERN}</g></g>}
      {items.light === "guirnalda" && <g transform="translate(0 26)"><path className="rm-seam" d={lights.path} />{lights.bulbs.map(({ x, y }, index) => <path key={index} className={index % 3 === 1 ? "rm-clay-pale rm-thin" : "rm-lamp rm-thin"} d={`M${x} ${y}c-11 9 -11 26 0 28c11 -2 11 -19 0 -28z`} />)}</g>}
      {items.plant === "planta-colgante" ? <g className="rm-hang" transform={place(at.hanging)}><g className="rm-swing">{HANGING_PLANT}</g></g> : null}
      {items.rug && <g transform={place(at.rug)}>{RUGS[items.rug]}</g>}
      {items.plant !== "nenufar" && plant}
      {dark && <rect className={night ? "rm-dark" : "rm-dusk"} width={at.width} height={at.height} />}
      <g transform={place(at.bed)}><ellipse className="rm-shadow" cx="0" cy="-4" rx="196" ry="16" />{bed.back}{asleep && <g className="rm-sleeper" transform="translate(-196 -236) scale(1.02)"><AxolotlFigure mood="asleep" /></g>}{bed.front}</g>
      {items.plant === "nenufar" && plant}
      {!asleep && <g transform={place(at.pet)}><AxolotlFigure mood={mood} /></g>}
      {items.toy && <g transform={place(at.toy)}><ellipse className="rm-shadow" cx="0" cy="-3" rx="46" ry="7" /><g className={mood === "playful" ? "rm-toy rm-played" : "rm-toy"}>{TOYS[items.toy]}</g></g>}
      {night && <rect className="rm-dim" width={at.width} height={at.height} />}
      {dark && lit && (items.light === "farolillo" ? <circle cx={at.lamp[0]} cy={94 * at.lamp[2]} r="250" fill={`url(#${id}g)`} /> : lights.bulbs.map(({ x, y }, index) => <circle key={index} cx={x} cy={y + 42} r="62" fill={`url(#${id}g)`} />))}
      {night && items.light === "luz-dia" && <path className="rm-moonbeam" d={beam} />}
    </svg>
  );
}
