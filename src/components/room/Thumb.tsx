import type { Item } from "@/domain/room";
import { BEDS, HANGING_PLANT, LANTERN, OBJECTS, PLANTS, RUGS, TOYS } from "./Items";
import { Wall } from "./RoomScene";

const BOX = { wall: "0 0 1200 760", bed: "-240 -210 480 230", rug: "-320 -100 640 200", plant: "-125 -232 250 244", object: "-90 -140 180 152", toy: "-105 -140 240 152", light: "-90 -10 180 190" } as const;
/** The same drawing as in the room, on its own. */
export function Thumb({ item: { id, place } }: { item: Item }) {
  const box = id === "planta-colgante" ? "-150 -14 300 300" : BOX[place];
  const bed = BEDS[id];
  return (
    <svg viewBox={box} className="thumb" aria-hidden="true" preserveAspectRatio={place === "wall" ? "xMidYMid slice" : "xMidYMid meet"}>
      {place === "wall" ? <><Wall id={id} width={1200} floor={660} /><rect className="rm-floor" y="660" width="1200" height="100" /></> : null}
      {bed && <>{bed.back}{bed.front}</>}
      {RUGS[id] ?? PLANTS[id] ?? OBJECTS[id] ?? TOYS[id]}
      {id === "planta-colgante" && HANGING_PLANT}
      {id === "farolillo" && LANTERN}
      {id === "luz-dia" && <><path className="rm-lamp" d="M-54 150V64A54 54 0 0 1 54 64V150Z" /><path className="rm-seam" d="M0 10V150M-54 96H54" /></>}
      {id === "guirnalda" && <><path className="rm-seam" d="M-86 40Q0 124 86 40" />{[[-62, 62], [-22, 80], [20, 80], [60, 63]].map(([x, y], index) => <path key={x} className={index % 2 ? "rm-clay-pale" : "rm-lamp"} d={`M${x} ${y}c-15 13 -15 36 0 39c15 -3 15 -26 0 -39z`} />)}</>}
    </svg>
  );
}
